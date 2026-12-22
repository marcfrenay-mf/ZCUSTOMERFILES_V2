sap.ui.define([
    "pcc/custfiles/zcustomerfilesv2/controller/BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/Fragment",
    "sap/ui/core/library",
    "sap/ui/core/syncStyleClass",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/core/format/DateFormat",
    "pcc/custfiles/zcustomerfilesv2/utils/formatter",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/m/MessagePopover",
    "sap/m/MessagePopoverItem",
    "sap/base/util/merge",
    "sap/ui/model/Sorter"
],
    /**
     * @param {typeof sap.ui.core.mvc.Controller} Controller
     */
    function (BaseController, JSONModel, Fragment, CoreLibrary, syncStyleClass, Filter, FilterOperator, d, formatter,
        MessageToast, MessageBox, MessagePopover, MessagePopoverItem, merge, Sorter) {
        "use strict";

        return BaseController.extend("pcc.custfiles.zcustomerfilesv2.controller.main", {
            // formatters used by the fragment (formatter:'.formatter.xxx')
            formatter: formatter,

            onInit: function () {

                this.sEmployeeNumber = null; //Selected EmployeeNumber
                // Get Component
                this.oComponent = this.getOwnerComponent();
                // Get global model
                this.oODataModel = this.getOwnerComponent().getModel();
                //Define an Main Model
                this._MainModel = new JSONModel({
                    busy: false,
                    isFileListLoading: false,
                    isEmployeeLoading: false,
                    // default: first day of the current month
                    defaultStartDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
                    FilesTableItems: [],
                    fileProcessTypeFilterList: [],
                    fileProcessTypeTableFilter: [],
                    fileTypeFilterList: [],
                    fileTypeTableFilter: [],
                    fileModeFilterList: [],
                    fileModeTableFilter: [],
                    visibleCount: 0,
                    selectedCount: 0,
                    searchValue: "",
                    sortPath: "",
                    sortDesc: false
                });
                // Set main model using BaseController       
                this.setModel(this._MainModel, "main");
                //this._initLocalModel();

                this.getRouter().getRoute("main").attachPatternMatched(this._onRouteMatched, this);

            },
            getDateSixMonthsBack: function () {
                var d = new Date();
                d.setMonth(d.getMonth() - 12);
                d.setDate(1);

                return d;
            },
            _initLocalModel: function () {
                this._MainModel.setProperty("/defaultStartDate", this.getDateSixMonthsBack());
            },
            _initMainModelBinding: function () {
                this.getFilesList();
            },
            _onRouteMatched: function (E) {

                this.oODataModel.metadataLoaded().then(function () {
                    this._initMainModelBinding();
                }.bind(this));
            },
            dateFormat: function (D) {
                // Format dates true to avoid TimeZone calculation issues
                var oDateFormat = d.getDateTimeInstance({
                    pattern: "yyyy-MM-dd"
                    //	UTC: true
                });
                return oDateFormat.format(D);
            },
            getFilesList: function () {
                var defaultStartDate = this.getModel("main").getProperty("/defaultStartDate");

                this._MainModel.setProperty("/isFilesTableLoading", true);
                // Global busy: shown on the whole panel while the list is (re)loading
                this._MainModel.setProperty("/busy", true);
                return this.readFileList(defaultStartDate).then(function (r) {
                    this._MainModel.setProperty("/isFilesTableLoading", false);
                    this._MainModel.setProperty("/busy", false);
                    return r;
                }.bind(this));
            },
            onRefreshPress: function () {
                this.getFilesList();
            },
            onDateChangedFileList: function (E) {
                var n = d.getDateInstance().parse(E.getParameter("newValue")),
                    o = E.getSource();

                if (n) {
                    this._MainModel.setProperty("/defaultStartDate", n);
                    this.getFilesList();
                } else {
                    n = new Date(Date.UTC(2000, 0, 1));
                    this._MainModel.setProperty("/defaultStartDate", n);
                }
            },
            onSearchFile: function (oEvent) {
                this._MainModel.setProperty("/searchValue", oEvent.getSource().getValue());
                this._applyTableFilters();
            },
            onDeletePress: function (oEvent) {
                var oSource = oEvent.getSource().getBindingContext("main");
                var oFile = oSource.getModel().getProperty(oSource.getPath());
                var oBundle = this.getResourceBundle();
                // ask for a confirmation before deleting
                MessageBox.confirm(oBundle.getText("confirmDeleteText", [oFile.DisplayName]), {
                    title: oBundle.getText("confirmDeleteTitle"),
                    actions: [MessageBox.Action.DELETE, MessageBox.Action.CANCEL],
                    emphasizedAction: MessageBox.Action.DELETE,
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.DELETE) {
                            this._deleteFile(oFile);
                        }
                    }.bind(this)
                });
            },

            _deleteFile: function (oFile) {
                this._MainModel.setProperty("/isFilesTableLoading", true);
                try {
                    this.oODataModel.read("/FileDeleteSet(FileName='" + oFile.FileName + "',FilePath='" + oFile.FilePath + "')", {
                        success: function (oResponse) {
                            this.getFilesList();
                            this._MainModel.setProperty("/isFilesTableLoading", false);
                        }.bind(this),
                        error: function (oError) {
                            this._MainModel.setProperty("/isFilesTableLoading", false);
                            MessageBox.error(this.getResourceBundle().getText("errorMessageUnableToDeleteFile"));
                        }.bind(this)
                    });
                } catch (err) {
                    this._MainModel.setProperty("/isFilesTableLoading", false);
                    MessageBox.error(this.getResourceBundle().getText("errorMessageUnableToDeleteFile"));
                }
            },

            onDownloadPress: function (oEvent) {
                var oSource = oEvent.getSource().getBindingContext("main");
                this._downloadFile(oSource.getModel().getProperty(oSource.getPath()));
            },

            // Download all the selected files, one after the other
            // (the browser may ask to allow multiple downloads / pop-ups)
            onDownloadSelection: function () {
                var aItems = this.getView().byId("FilesTable").getSelectedItems();
                aItems.forEach(function (oItem, i) {
                    var oFile = oItem.getBindingContext("main").getObject();
                    setTimeout(this._downloadFile.bind(this, oFile), i * 800);
                }.bind(this));
            },

            _downloadFile: function (oFile) {
                try {
                    this.oODataModel.read("/FileAttachmentSet(FileName='" + oFile.FileName + "',FilePath='" + oFile.FilePath + "')", {
                        success: function (oResponse) {
                            if (oResponse &&
                                oResponse.hasOwnProperty("__metadata") &&
                                oResponse.__metadata.hasOwnProperty("media_src") &&
                                oResponse.__metadata.media_src) {
                                // 1. the URI of the main OData service (as stored in the manifest.json)
                                var sServiceUri = this.getOwnerComponent().getManifestEntry("/sap.app/dataSources/mainService/uri");
                                // 2. the URL of the OData call to get the attachment
                                var oAnchor = document.createElement("a");
                                var sLink = oResponse.__metadata.media_src;
                                oAnchor.href = sLink;
                                var sUrl = oAnchor.pathname;
                                // 3. the URL of the metadata of the main OData service
                                var sDataPath = "";
                                var oModel = this.getModel();
                                if (oModel) {
                                    if (oModel.getMetadataUrl) {
                                        // the main model has a getter for the URL of the metadata/service
                                        sDataPath = oModel.getMetadataUrl();
                                    } else if (oModel.sServiceUrl) {
                                        // the main model has a variable for the metadata/service URL
                                        sDataPath = oModel.sServiceUrl;
                                    }
                                    // now we need to 'strip and combine' to create the correct URL
                                    // 1. strip dots from the metadata/service URL
                                    sDataPath = sDataPath.replace("..", "");
                                    // 2. strip the URI of the main OData service of manifest.json
                                    // from the metadata/service URL
                                    sDataPath = sDataPath.substr(0, sDataPath.indexOf(sServiceUri));
                                    // 3. combine metadata/service URL with URL of OData call to get the attachment
                                    sUrl = sDataPath.concat(sUrl);

                                    // finally we pass the actual call to the UI5 framework
                                    // and we make sure double slashes are avoided in the URL
                                    sap.m.URLHelper.redirect(sUrl.replace("//", "/"), true);
                                }
                            }
                        }.bind(this),
                        error: function (oError) {
                            MessageBox.error(this.getResourceBundle().getText("errorMessageUnableToOpenAttachment"));
                        }.bind(this)
                    });
                } catch (err) {
                    MessageBox.error(this.getResourceBundle().getText("errorMessageUnableToOpenAttachment"));
                }
            },

            // ---- sorting, selection, reset ----
            onSortColumn: function (oEvent) {
                var sPath = oEvent.getSource().data("sortPath");
                var sCurrent = this._MainModel.getProperty("/sortPath");
                var bDesc = this._MainModel.getProperty("/sortDesc");
                // same column again: toggle the direction, otherwise ascending
                this._MainModel.setProperty("/sortDesc", sPath === sCurrent ? !bDesc : false);
                this._MainModel.setProperty("/sortPath", sPath);
                this._applySort();
            },
            _applySort: function () {
                var l = this.getView().byId("FilesTable").getBinding("items");
                var sPath = this._MainModel.getProperty("/sortPath");
                if (l) {
                    l.sort(sPath ? new Sorter(sPath, this._MainModel.getProperty("/sortDesc")) : []);
                }
            },
            onSelectionChange: function () {
                this._updateSelectedCount();
            },
            _updateSelectedCount: function () {
                this._MainModel.setProperty("/selectedCount", this.getView().byId("FilesTable").getSelectedItems().length);
            },
            onTableUpdateFinished: function (oEvent) {
                // number of rows after filtering
                this._MainModel.setProperty("/visibleCount", oEvent.getParameter("total") || 0);
                this._updateSelectedCount();
            },
            onResetFilters: function () {
                var oView = this.getView();
                oView.byId("processTypeComboBox").setSelectedKeys([]);
                oView.byId("fileTypeComboBox").setSelectedKeys([]);
                ["TPY", "PRD", "POST"].forEach(function (sMode) {
                    oView.byId("mode" + sMode + "Btn").setPressed(false);
                });
                oView.byId("searchField").setValue("");
                this._MainModel.setProperty("/fileProcessTypeTableFilter", []);
                this._MainModel.setProperty("/fileTypeTableFilter", []);
                this._MainModel.setProperty("/fileModeTableFilter", []);
                this._MainModel.setProperty("/searchValue", "");
                this._applyTableFilters();
            },
            onProcessTypeComboBox: function (m) {
                var o = m.getSource(),
                    selectedItems = o.getSelectedKeys();

                var l = this.getView().byId("FilesTable").getBinding("items");
                if (selectedItems === undefined || selectedItems.length === 0) {
                    this._MainModel.setProperty("/fileProcessTypeTableFilter", []);
                } else {
                    var aFilter = [];
                    if (selectedItems) {
                        var len = selectedItems.length,
                            i;
                        for (i = 0; i < len; i++) {
                            aFilter.push(new Filter("ProcessType", FilterOperator.EQ, selectedItems[i]));
                        }
                    }
                    this._MainModel.setProperty("/fileProcessTypeTableFilter", aFilter);

                }
                this._applyTableFilters();
            },
            onTypeComboBox: function (m) {
                var o = m.getSource(),
                    selectedItems = o.getSelectedKeys();

                var l = this.getView().byId("FilesTable").getBinding("items");
                if (selectedItems === undefined || selectedItems.length === 0) {
                    this._MainModel.setProperty("/fileTypeTableFilter", []);
                } else {
                    var aFilter = [];
                    if (selectedItems) {
                        var len = selectedItems.length,
                            i;
                        for (i = 0; i < len; i++) {
                            aFilter.push(new Filter("Type", FilterOperator.EQ, selectedItems[i]));
                        }
                    }
                    this._MainModel.setProperty("/fileTypeTableFilter", aFilter);

                }
                this._applyTableFilters();
            },
            // The legend buttons are the mode filter: every pressed button is a mode to keep (none pressed = all modes)
            onModeToggle: function () {
                var oView = this.getView();
                var aFilter = ["TPY", "PRD", "POST"].filter(function (sMode) {
                    return oView.byId("mode" + sMode + "Btn").getPressed();
                }).map(function (sMode) {
                    return new Filter("Mode", FilterOperator.EQ, sMode);
                });
                this._MainModel.setProperty("/fileModeTableFilter", aFilter);
                this._applyTableFilters();
            },
            // Combine the filters: OR inside one filter group, AND between the groups (+ file name search)
            _applyTableFilters: function () {
                var l = this.getView().byId("FilesTable").getBinding("items");
                var aAll = [];
                ["/fileProcessTypeTableFilter", "/fileTypeTableFilter", "/fileModeTableFilter"].forEach(function (sPath) {
                    var aGroup = this._MainModel.getProperty(sPath);
                    if (aGroup && aGroup.length > 0) {
                        aAll.push(new Filter({ filters: aGroup, and: false }));
                    }
                }.bind(this));
                var sSearch = this._MainModel.getProperty("/searchValue");
                if (sSearch) {
                    // search in the displayed name and in the mode
                    aAll.push(new Filter({
                        filters: [
                            new Filter("DisplayName", FilterOperator.Contains, sSearch),
                            new Filter("Mode", FilterOperator.Contains, sSearch)
                        ],
                        and: false
                    }));
                }
                l.filter(aAll);
            },
            readFileList: function (defaultStartDate) {
                return new Promise(function (resolve, reject) {
                    this.oODataModel.read("/FileSet", {
                        filters: [
                            new Filter("StartDate", FilterOperator.EQ, this.dateFormat(defaultStartDate)),
                        ],
                        success: function (r) {
                            var aList = r.results;
                            // FileName comes as "<MODE>~<name>" (e.g. PRD~REPORT.XLS); legacy files have no prefix.
                            // FileName is kept untouched for the OData calls (download / delete).
                            aList.forEach(function (oFile) {
                                var iSep = oFile.FileName.indexOf("~");
                                oFile.Mode = iSep > 0 ? oFile.FileName.substring(0, iSep) : "";
                                var sName = iSep > 0 ? oFile.FileName.substring(iSep + 1) : oFile.FileName;
                                // the extension is already shown in the "Type" column
                                var iDot = sName.lastIndexOf(".");
                                oFile.DisplayName = iDot > 0 ? sName.substring(0, iDot) : sName;
                                // numeric size, used to sort the "Size" column
                                oFile.SizeNum = parseInt(oFile.Size, 10) || 0;
                            });
                            this._MainModel.setProperty("/FilesTableItems", aList);
                            this.setFileProcessTypeFilterList(aList);
                            this.setFileTypeFilterList(aList);
                            this.setFileModeFilterList(aList);
                            this._MainModel.setProperty("/isFilesTableLoading", false);
                            resolve(r);
                        }.bind(this),
                        error: function (oError) {
                            resolve(oError);
                        }
                    });
                }.bind(this));
            },
            setFileProcessTypeFilterList: function (L) {
                if (L) {
                    var flags = [],
                        K = [],
                        l = L.length,
                        i;
                    for (i = 0; i < l; i++) {
                        if (flags[L[i].ProcessType])
                            continue;
                        flags[L[i].ProcessType] = true;
                        K.push(L[i]);
                    }
                }
                //Set file Process Type list  with unique Type property values
                this._MainModel.setProperty("/fileProcessTypeFilterList", K);
            },
            setFileTypeFilterList: function (L) {
                if (L) {
                    var flags = [],
                        K = [],
                        l = L.length,
                        i;
                    for (i = 0; i < l; i++) {
                        if (flags[L[i].Type])
                            continue;
                        flags[L[i].Type] = true;
                        K.push(L[i]);
                    }
                }
                //Set file Process Type list  with unique Type property values
                this._MainModel.setProperty("/fileTypeFilterList", K);
            },
            setFileModeFilterList: function (L) {
                // unique, non-empty modes (legacy files without mode are not listed)
                var K = [],
                    flags = {};
                (L || []).forEach(function (oFile) {
                    if (oFile.Mode && !flags[oFile.Mode]) {
                        flags[oFile.Mode] = true;
                        K.push({ Mode: oFile.Mode });
                    }
                });
                this._MainModel.setProperty("/fileModeFilterList", K);
            },
        });
    });
