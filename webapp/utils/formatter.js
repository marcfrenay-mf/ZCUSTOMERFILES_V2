sap.ui.define([
    "sap/ui/model/odata/type/Decimal",
    "sap/ui/core/format/DateFormat",
    "sap/ui/core/format/NumberFormat",
    "sap/ui/core/LocaleData",
], function (D, d, N, L) {
    "use strict";
    const endOfTimeDef = new Date(9999, 11, 31);
    
    return {
        // File size (string of bytes) -> "12 KB" / "1.4 MB"
        formatSize: function (vSize) {
            var n = parseInt(vSize, 10);
            if (isNaN(n)) { return ""; }
            if (n < 1024) { return n + " B"; }
            if (n < 1024 * 1024) { return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB"; }
            return (n / (1024 * 1024)).toFixed(1) + " MB";
        },

        // Date -> "Today 18:22" / "Yesterday 14:45" / "2026/12/19 09:10"
        formatRelativeDate: function (oDate, sToday, sYesterday) {
            if (!(oDate instanceof Date) || isNaN(oDate)) { return ""; }
            var pad = function (v) { return ("0" + v).slice(-2); };
            var sTime = pad(oDate.getHours()) + ":" + pad(oDate.getMinutes());
            var oNow = new Date();
            var iDays = Math.round((new Date(oNow.getFullYear(), oNow.getMonth(), oNow.getDate()) -
                new Date(oDate.getFullYear(), oDate.getMonth(), oDate.getDate())) / 86400000);
            if (iDays === 0) { return sToday + " " + sTime; }
            if (iDays === 1) { return sYesterday + " " + sTime; }
            return oDate.getFullYear() + "/" + pad(oDate.getMonth() + 1) + "/" + pad(oDate.getDate()) + " " + sTime;
        },

        // Full date for the tooltip
        formatFullDate: function (oDate) {
            if (!(oDate instanceof Date) || isNaN(oDate)) { return ""; }
            return d.getDateTimeInstance({ pattern: "yyyy/MM/dd HH:mm:ss" }).format(oDate);
        },

        // Mode -> ObjectStatus colour
        modeState: function (sMode) {
            switch (sMode) {
                case "TPY": return "Information";
                case "PRD": return "Success";
                case "POST": return "Warning";
                default: return "None";
            }
        },

        // File extension -> icon
        fileIcon: function (sType) {
            switch ((sType || "").toLowerCase()) {
                case "xls": case "xlsx": return "sap-icon://excel-attachment";
                case "pdf": return "sap-icon://pdf-attachment";
                case "csv": case "txt": return "sap-icon://attachment-text-file";
                case "xml": return "sap-icon://attachment-html";
                default: return "sap-icon://document";
            }
        },

        formatDate: function (oDate) {
            var dateFormat = d.getInstance({ style: "medium" });
            var endOfTime = dateFormat.format(endOfTimeDef);

            if (oDate === endOfTime) {
                return;
            } else {
                return oDate;
            }
        },
    };
}, true);