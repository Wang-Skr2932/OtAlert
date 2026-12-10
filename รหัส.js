// 🔐 รหัสผ่านเชื่อมต่อ JSON API สำหรับแอป PWA (เว้นว่าง '' หากไม่ต้องการบังคับตรวจ หรือตั้งค่าผ่าน setApiAccessKey('รหัสของคุณ'))
var API_ACCESS_KEY = "z5+hbbTLfDM4XmOJ3dnDNejqM12z/Ozh8lDM9sAcubtFHrdzputMWHvwvm4Uch03BLpAAESVM7Rw5/C2Krn2yO7N929Mxu2jE0/MUzaABsrfSjy6ayJIEiBsDPTJpIkyq+paZr1UtYlXBpLDK55dXQdB04t89/1O/w1cDnyilFU=";
var API_ACCESS_KEY_PROP = "Cedf0f73063dc7eaa0acda90cdcb36aa3";

function getExpectedApiKey_() {
  try {
    var propKey = PropertiesService.getScriptProperties().getProperty(API_ACCESS_KEY_PROP);
    if (propKey && String(propKey).trim() !== '') {
      return String(propKey).trim();
    }
  } catch (e) {}
  return String(API_ACCESS_KEY || '').trim();
}

/**
 * เรียกใช้ 1 ครั้งใน Apps Script Editor เพื่อตั้งรหัสผ่าน API อย่างปลอดภัย
 */
function setApiAccessKey(newKey) {
  var clean = String(newKey || '').trim();
  if (!clean) {
    PropertiesService.getScriptProperties().deleteProperty(API_ACCESS_KEY_PROP);
    return 'ล้างรหัสผ่าน API แล้ว';
  }
  PropertiesService.getScriptProperties().setProperty(API_ACCESS_KEY_PROP, clean);
  return 'บันทึก API Key ลง Script Properties เรียบร้อยแล้ว';
}

function verifyApiToken_(token) {
  var expected = getExpectedApiKey_();
  if (!expected) return true;
  return String(token || '').trim() === expected;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getAllAppData() {
  var initialData = getInitialData();
  var internetPlans = (typeof getInternetPlans === 'function') ? getInternetPlans() : [];
  var monthlyExpenses = getMonthlyExpenses('ALL');
  return {
    initialData: initialData,
    internetPlans: internetPlans,
    monthlyExpenses: monthlyExpenses
  };
}

function dispatchApiAction_(action, payload, isReadOnly) {
  var p = payload || {};
  switch (action) {
    case 'ping':
      return {
        pong: true,
        requiresAuth: !!getExpectedApiKey_(),
        serverTime: new Date().toISOString()
      };
    case 'getInitialData':
      return getInitialData();
    case 'getAllAppData':
      return getAllAppData();
    case 'getCustomHolidaysFromSheet':
      return getCustomHolidaysFromSheet();
    case 'getMonthlyExpenses':
      return getMonthlyExpenses(p.yearMonth || 'ALL');
    case 'getInternetPlans':
      if (typeof getInternetPlans !== 'function') {
        throw new Error('ไม่พบฟังก์ชัน getInternetPlans ในโปรเจกต์');
      }
      return getInternetPlans();
    case 'getInternetRenewalCalendarItems':
      if (typeof getInternetRenewalCalendarItems !== 'function') {
        throw new Error('ไม่พบฟังก์ชัน getInternetRenewalCalendarItems ในโปรเจกต์');
      }
      return getInternetRenewalCalendarItems(Number(p.year), Number(p.monthIndex0));
  }

  if (isReadOnly) {
    throw new Error('คำสั่ง "' + action + '" ต้องเรียกผ่าน POST');
  }

  switch (action) {
    case 'addScheduleWithImage':
      return addScheduleWithImage(p);
    case 'updateSchedule':
      return updateSchedule(p.rowIndex, p.date, p.shift, p.rate);
    case 'quickUpdateImage':
      return quickUpdateImage(p.rowIndex, p.dataUrl, p.fileName);
    case 'deleteScheduleImage':
      return deleteScheduleImage(p.rowIndex);
    case 'deleteSchedule':
      return deleteSchedule(p.rowIndex);
    case 'addCustomHolidayToSheet':
      return addCustomHolidayToSheet(p.dateStr, p.nameStr);
    case 'deleteCustomHolidayFromSheet':
      return deleteCustomHolidayFromSheet(p.dateKey);
    case 'saveMonthlyExpense':
      return saveMonthlyExpense(p);
    case 'saveMonthlyExpensesBatch':
      return saveMonthlyExpensesBatch(p.items || p);
    case 'deleteMonthlyExpense':
      return deleteMonthlyExpense(p.rowIndex);
    case 'saveInternetPlan':
      if (typeof saveInternetPlan !== 'function') {
        throw new Error('ไม่พบฟังก์ชัน saveInternetPlan ในโปรเจกต์');
      }
      return saveInternetPlan(p);
    case 'deleteInternetPlan':
      if (typeof deleteInternetPlan !== 'function') {
        throw new Error('ไม่พบฟังก์ชัน deleteInternetPlan ในโปรเจกต์');
      }
      return deleteInternetPlan(p.rowIndex);
    case 'syncInternetPlansToGoogleCalendar':
      if (typeof syncInternetPlansToGoogleCalendar !== 'function') {
        throw new Error('ไม่พบฟังก์ชัน syncInternetPlansToGoogleCalendar ในโปรเจกต์');
      }
      return syncInternetPlansToGoogleCalendar();
    case 'testSendInternetLineAlert':
      if (typeof testSendInternetLineAlert !== 'function') {
        throw new Error('ไม่พบฟังก์ชัน testSendInternetLineAlert ในโปรเจกต์');
      }
      return testSendInternetLineAlert();
    default:
      throw new Error('ไม่รู้จักคำสั่ง API: ' + action);
  }
}

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  if (params.action) {
    try {
      if (!verifyApiToken_(params.token)) {
        return jsonResponse_({ ok: false, code: 'UNAUTHORIZED', error: 'รหัสผ่านเชื่อมต่อ API ไม่ถูกต้อง' });
      }
      var payload = {};
      if (params.payload) {
        payload = JSON.parse(params.payload);
      } else {
        payload = params;
      }
      var data = dispatchApiAction_(String(params.action).trim(), payload, true);
      return jsonResponse_({ ok: true, data: data });
    } catch (err) {
      return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
    }
  }

  if (params.format === 'json') {
    return jsonResponse_({
      ok: true,
      service: 'Duty Schedule JSON API',
      requiresAuth: !!getExpectedApiKey_()
    });
  }

  try {
    return HtmlService.createTemplateFromFile('Index')
      .evaluate()
      .setTitle('ระบบจัดการตารางเวร')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (err) {
    return jsonResponse_({
      ok: true,
      service: 'Duty Schedule JSON API',
      requiresAuth: !!getExpectedApiKey_()
    });
  }
}

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(rawBody);
    var action = String((body && body.action) || '').trim();
    var token = body ? body.token : '';
    var payload = (body && body.payload !== undefined) ? body.payload : {};

    if (!action) {
      return jsonResponse_({ ok: false, error: 'กรุณาระบุ action ในคำขอ API' });
    }
    if (!verifyApiToken_(token)) {
      return jsonResponse_({ ok: false, code: 'UNAUTHORIZED', error: 'รหัสผ่านเชื่อมต่อ API ไม่ถูกต้อง' });
    }

    var result = dispatchApiAction_(action, payload, false);
    return jsonResponse_({ ok: true, data: result });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

var LINE_ACCESS_TOKEN = "z5+hbbTLfDM4XmOJ3dnDNejqM12z/Ozh8lDM9sAcubtFHrdzputMWHvwvm4Uch03BLpAAESVM7Rw5/C2Krn2yO7N929Mxu2jE0/MUzaABsrfSjy6ayJIEiBsDPTJpIkyq+paZr1UtYlXBpLDK55dXQdB04t89/1O/w1cDnyilFU=";
var LINE_USER_ID = "Cedf0f73063dc7eaa0acda90cdcb36aa3";

var TARGET_ALERT_EMP_ID = "EMP001";
var TARGET_ALERT_NAME = "สุกรี มามะแตฮะ";

function isTargetAlertPerson_(empId, empName) {
  var idStr = String(empId || '').trim();
  var nameStr = String(empName || '').trim();
  return idStr === TARGET_ALERT_EMP_ID || nameStr.indexOf('สุกรี') !== -1;
}

// 🗓️ รายการวันหยุดนักขัตฤกษ์สำคัญของไทย
function getThaiHolidays(year) {
  var holidays = {
    [year + "-01-01"]: "วันขึ้นปีใหม่",
    [year + "-02-12"]: "วันตรุษจีน",
    [year + "-02-26"]: "วันมาฆบูชา",
    [year + "-04-06"]: "วันจักรี",
    [year + "-04-13"]: "วันสงกรานต์",
    [year + "-04-14"]: "วันสงกรานต์",
    [year + "-04-15"]: "วันสงกรานต์",
    [year + "-05-01"]: "วันแรงงาน",
    [year + "-05-04"]: "วันฉัตรมงคล",
    [year + "-05-31"]: "วันวิสาขบูชา",
    [year + "-06-03"]: "วันเฉลิมฯ พระราชินี",
    [year + "-07-28"]: "วันเฉลิมฯ ร.10",
    [year + "-07-29"]: "วันอาสาฬหบูชา",
    [year + "-07-30"]: "วันเข้าพรรษา",
    [year + "-08-12"]: "วันแม่แห่งชาติ",
    [year + "-10-13"]: "วันนวมินทรมหาราช",
    [year + "-10-23"]: "วันปิยมหาราช",
    [year + "-12-05"]: "วันพ่อแห่งชาติ",
    [year + "-12-10"]: "วันรัฐธรรมนูญ",
    [year + "-12-31"]: "วันสิ้นปี"
  };
  return holidays;
}

// ✨ วันหยุดพิเศษเพิ่มเติมในโค้ด (รูปแบบ "YYYY-MM-DD": "คำอธิบาย")
var EXTRA_HOLIDAYS = {
  // ตัวอย่าง: "2026-12-30": "วันหยุดพิเศษ"
};

var CUSTOM_HOLIDAY_SHEET_NAME = 'CustomHolidays';

function getCustomHolidaySheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CUSTOM_HOLIDAY_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CUSTOM_HOLIDAY_SHEET_NAME);
    sheet.appendRow(['วันที่', 'ชื่อวันหยุด']);
  }
  return sheet;
}

function getCustomHolidaysFromSheet() {
  var sheet = getCustomHolidaySheet_();
  var values = sheet.getDataRange().getValues();
  var result = {};
  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';

  for (var i = 1; i < values.length; i++) {
    var rawDate = values[i][0];
    var label = String(values[i][1] || '').trim();
    if (!rawDate || !label) continue;

    var dateKey = '';
    if (Object.prototype.toString.call(rawDate) === '[object Date]' && !isNaN(rawDate.getTime())) {
      dateKey = Utilities.formatDate(rawDate, tz, 'yyyy-MM-dd');
    } else {
      dateKey = String(rawDate).trim().substring(0, 10);
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      result[dateKey] = label;
    }
  }
  return result;
}

function addCustomHolidayToSheet(dateStr, nameStr) {
  var cleanDate = String(dateStr || '').trim().substring(0, 10);
  var cleanName = String(nameStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !cleanName) {
    throw new Error('กรุณาระบุวันที่ (YYYY-MM-DD) และชื่อวันหยุดให้ครบถ้วน');
  }

  var sheet = getCustomHolidaySheet_();
  var values = sheet.getDataRange().getValues();
  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';

  for (var i = 1; i < values.length; i++) {
    var existing = values[i][0];
    var existingKey = '';
    if (Object.prototype.toString.call(existing) === '[object Date]' && !isNaN(existing.getTime())) {
      existingKey = Utilities.formatDate(existing, tz, 'yyyy-MM-dd');
    } else {
      existingKey = String(existing).trim().substring(0, 10);
    }
    if (existingKey === cleanDate) {
      sheet.getRange(i + 1, 2).setValue(cleanName);
      return getCustomHolidaysFromSheet();
    }
  }

  sheet.appendRow([cleanDate, cleanName]);
  return getCustomHolidaysFromSheet();
}

function deleteCustomHolidayFromSheet(dateKey) {
  var targetKey = String(dateKey || '').trim().substring(0, 10);
  var sheet = getCustomHolidaySheet_();
  var values = sheet.getDataRange().getValues();
  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';

  for (var i = values.length - 1; i >= 1; i--) {
    var existing = values[i][0];
    var existingKey = '';
    if (Object.prototype.toString.call(existing) === '[object Date]' && !isNaN(existing.getTime())) {
      existingKey = Utilities.formatDate(existing, tz, 'yyyy-MM-dd');
    } else {
      existingKey = String(existing).trim().substring(0, 10);
    }
    if (existingKey === targetKey) {
      sheet.deleteRow(i + 1);
    }
  }
  return getCustomHolidaysFromSheet();
}

function getAllCombinedHolidaysForYear_(year) {
  return Object.assign(
    {},
    getThaiHolidays(year) || {},
    EXTRA_HOLIDAYS || {},
    getCustomHolidaysFromSheet() || {}
  );
}

/**
 * ตรวจสอบว่าวันที่ระบุ (รูปแบบ YYYY-MM-DD) เป็น "วันทำการ" หรือไม่
 * (ไม่ใช่วันเสาร์-อาทิตย์ และไม่อยู่ในรายการวันหยุดรวม)
 */
function isWorkingDayDateKey_(dateKey, holidaysMap) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  var parts = dateKey.split('-');
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10) - 1;
  var d = parseInt(parts[2], 10);
  var dt = new Date(y, m, d);
  var dow = dt.getDay(); // 0 = อาทิตย์, 6 = เสาร์
  if (dow === 0 || dow === 6) return false;
  if (holidaysMap && holidaysMap[dateKey]) return false;
  return true;
}

/**
 * คำนวณจำนวนวันทำการในเดือนที่กำหนด (1 - 12)
 * นับเฉพาะ จันทร์ - ศุกร์ และหักวันหยุดตาม getThaiHolidays + EXTRA_HOLIDAYS + CustomHolidays
 */
function getWorkingDaysInMonth(year, month) {
  var holidays = getAllCombinedHolidaysForYear_(year);
  var daysInMonth = new Date(year, month, 0).getDate();
  var workingDays = 0;

  for (var day = 1; day <= daysInMonth; day++) {
    var dateObj = new Date(year, month - 1, day);
    var dayOfWeek = dateObj.getDay(); // 0 = อาทิตย์, 6 = เสาร์

    if (dayOfWeek === 0 || dayOfWeek === 6) continue;

    var mm = String(month).padStart(2, '0');
    var dd = String(day).padStart(2, '0');
    var dateKey = year + '-' + mm + '-' + dd;

    if (holidays[dateKey]) continue;

    workingDays++;
  }

  return workingDays;
}

function getInitialData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var masterSheet = ss.getSheetByName('Master_Data');
  if (!masterSheet) {
    masterSheet = ss.insertSheet('Master_Data');
    masterSheet.appendRow(['รหัสพนักงาน', 'ชื่อ-นามสกุล', 'อีเมล', 'แผนก']);
    masterSheet.appendRow(['EMP001', 'สุกรี มามะแตฮะ', 'wangskr31@gmail.com', 'ห้องยา']);
  }

  var scheduleSheet = ss.getSheetByName('Schedule');
  if (!scheduleSheet) {
    scheduleSheet = ss.insertSheet('Schedule');
    scheduleSheet.appendRow(['วันที่', 'รหัสพนักงาน', 'ช่วงเวลา', 'สถานะ', 'ลิงก์รูปภาพ', 'ค่าเวร']);
  }

  var masterData = masterSheet.getDataRange().getValues();
  var scheduleData = scheduleSheet.getDataRange().getValues();

  var staffList = [];
  var staffMap = {};

  for (var i = 1; i < masterData.length; i++) {
    if (masterData[i][0]) {
      var staff = {
        empId: String(masterData[i][0]),
        name: masterData[i][1],
        email: masterData[i][2],
        dept: masterData[i][3]
      };
      staffList.push(staff);
      staffMap[staff.empId] = staff;
    }
  }

  var schedules = [];
  var today = new Date();
  today.setHours(0, 0, 0, 0);

  var completedShifts = 0;
  var upcomingShifts = 0;
  var todayCount = 0;

  for (var j = 1; j < scheduleData.length; j++) {
    var rawDate = scheduleData[j][0];
    if (!rawDate) continue;

    var dutyDate = new Date(rawDate);
    dutyDate.setHours(0, 0, 0, 0);

    var formattedDate = Utilities.formatDate(new Date(rawDate), Session.getScriptTimeZone() || 'Asia/Bangkok', "yyyy-MM-dd");
    var empId = String(scheduleData[j][1]);

    if (!empId || !staffMap[empId]) continue;

    var shift = scheduleData[j][2];
    var staffInfo = staffMap[empId];
    var imageUrl = scheduleData[j][4] || '';

    var shiftStatus = "";
    if (dutyDate.getTime() <= today.getTime()) {
      shiftStatus = "อยู่แล้ว";
      completedShifts++;
    } else {
      shiftStatus = "ยังไม่ได้อยู่";
      upcomingShifts++;
    }

    if (dutyDate.getTime() === today.getTime()) {
      todayCount++;
    }

    var rateVal = parseFloat(scheduleData[j][5]) || 0;

    schedules.push({
      rowIndex: j + 1,
      date: formattedDate,
      empId: empId,
      empName: staffInfo.name,
      dept: staffInfo.dept,
      shift: shift,
      status: shiftStatus,
      imageUrl: imageUrl,
      rate: rateVal
    });
  }

  var totalShifts = schedules.length;
  var ratePerShift = 400;

  var currentYear = new Date().getFullYear();
  var customHolidays = getCustomHolidaysFromSheet();
  var combinedHolidays = Object.assign(
    {},
    getThaiHolidays(currentYear - 1),
    getThaiHolidays(currentYear),
    getThaiHolidays(currentYear + 1),
    EXTRA_HOLIDAYS,
    customHolidays
  );

  return {
    staffList: staffList,
    schedules: schedules,
    holidays: combinedHolidays,
    customHolidays: customHolidays,
    totalStaff: staffList.length,
    todayCount: todayCount,
    stats: {
      completedShifts: completedShifts,
      completedMoney: completedShifts * ratePerShift,
      upcomingShifts: upcomingShifts,
      upcomingMoney: upcomingShifts * ratePerShift,
      totalShifts: totalShifts,
      totalMoney: totalShifts * ratePerShift
    }
  };
}

function addScheduleWithImage(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Schedule');
  if (!sheet) {
    sheet = ss.insertSheet('Schedule');
    sheet.appendRow(['วันที่', 'รหัสพนักงาน', 'ช่วงเวลา', 'สถานะ', 'ลิงก์รูปภาพ', 'ค่าเวร']);
  }

  var imageUrl = '';
  if (data.fileData && data.fileName) {
    var folder = getOrCreateFolder('Duty_Schedule_Images');
    var blob = parseDataUrl(data.fileData, data.fileName);
    var file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    imageUrl = file.getUrl();
  }

  sheet.appendRow([data.date, data.empId, data.shift, 'Pending', imageUrl, data.rate || 0]);
  return { success: true };
}

function updateSchedule(rowIndex, date, shift, rate) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Schedule');
  var idx = parseInt(rowIndex, 10);
  if (isNaN(idx) || idx < 2 || idx > sheet.getLastRow()) {
    throw new Error('ไม่พบแถวตารางเวรที่ต้องการแก้ไข');
  }
  sheet.getRange(idx, 1).setValue(date);
  sheet.getRange(idx, 3).setValue(shift);
  if (rate !== undefined && rate !== null && rate !== '') {
    sheet.getRange(idx, 6).setValue(Number(rate) || 0);
  }
  return { success: true };
}

function quickUpdateImage(rowIndex, dataUrl, fileName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Schedule');
  var idx = parseInt(rowIndex, 10);
  if (isNaN(idx) || idx < 2 || idx > sheet.getLastRow()) {
    throw new Error('ไม่พบแถวตารางเวรที่ต้องการเปลี่ยนรูป');
  }
  var folder = getOrCreateFolder('Duty_Schedule_Images');
  var blob = parseDataUrl(dataUrl, fileName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var imageUrl = file.getUrl();

  sheet.getRange(idx, 5).setValue(imageUrl);
  return { success: true };
}

function deleteSchedule(rowIndex) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Schedule');
  var idx = parseInt(rowIndex, 10);
  if (isNaN(idx) || idx < 2 || idx > sheet.getLastRow()) {
    throw new Error('ไม่พบแถวตารางเวรที่ต้องการลบ');
  }
  sheet.deleteRow(idx);
  return { success: true };
}

function getOrCreateFolder(folderName) {
  var folders = DriveApp.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  } else {
    return DriveApp.createFolder(folderName);
  }
}

function parseDataUrl(dataUrl, fileName) {
  var splitData = dataUrl.split(',');
  var contentType = splitData[0].match(/:(.*?);/)[1];
  var decoded = Utilities.base64Decode(splitData[1]);
  return Utilities.newBlob(decoded, contentType, fileName);
}

function deleteScheduleImage(rowIndex) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Schedule');
  var idx = parseInt(rowIndex, 10);
  if (isNaN(idx) || idx < 2 || idx > sheet.getLastRow()) {
    throw new Error('ไม่พบแถวตารางเวรที่ต้องการลบรูป');
  }
  sheet.getRange(idx, 5).setValue('');
  return { success: true };
}

// 🎨 ส่งข้อความแจ้งเตือนรูปแบบ Flex Message (การ์ดสวยงาม) เข้า LINE
function sendLineFlexNotification(titleText, dateText, dutyItems, footerText) {
  if (!LINE_ACCESS_TOKEN || !LINE_USER_ID) return;

  var contentsVal = {
    "type": "bubble",
    "header": {
      "type": "box",
      "layout": "vertical",
      "contents": [
        {
          "type": "text",
          "text": titleText,
          "weight": "bold",
          "color": "#ffffff",
          "size": "md"
        },
        {
          "type": "text",
          "text": "📅 " + dateText,
          "color": "#E6FFFA",
          "size": "sm",
          "margin": "sm"
        }
      ],
      "backgroundColor": "#115E54",
      "paddingAll": "15px"
    },
    "body": {
      "type": "box",
      "layout": "vertical",
      "contents": dutyItems,
      "spacing": "md",
      "paddingAll": "15px"
    },
    "footer": {
      "type": "box",
      "layout": "vertical",
      "contents": [
        {
          "type": "text",
          "text": footerText,
          "size": "xs",
          "color": "#888888",
          "align": "center"
        }
      ],
      "paddingAll": "10px"
    }
  };

  var url = "https://api.line.me/v2/bot/message/push";
  var payload = {
    "to": LINE_USER_ID,
    "messages": [
      {
        "type": "flex",
        "altText": titleText + " (" + dateText + ")",
        "contents": contentsVal
      }
    ]
  };

  var options = {
    "method": "post",
    "headers": {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + LINE_ACCESS_TOKEN
    },
    "payload": JSON.stringify(payload),
    "muteHttpExceptions": true
  };

  try {
    UrlFetchApp.fetch(url, options);
  } catch (error) {
    Logger.log("LINE Flex Error: " + error.toString());
  }
}

// 🔔 1. ฟังก์ชันแจ้งเตือน "ล่วงหน้า 1 วัน" เฉพาะของสุกรี (Flex Message)
function sendAdvanceReminderOnlyOnDuty() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var scheduleSheet = ss.getSheetByName('Schedule');
  var masterSheet = ss.getSheetByName('Master_Data');

  if (!scheduleSheet || !masterSheet) return;
  if (!LINE_ACCESS_TOKEN || !LINE_USER_ID) return;

  var scheduleData = scheduleSheet.getDataRange().getValues();
  var masterData = masterSheet.getDataRange().getValues();

  var staffMap = {};
  for (var i = 1; i < masterData.length; i++) {
    if (masterData[i][0]) {
      staffMap[String(masterData[i][0])] = masterData[i][1];
    }
  }

  var tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  var thaiMonths = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
  var dayNum = tomorrow.getDate();
  var monthName = thaiMonths[tomorrow.getMonth()];
  var thaiYear = tomorrow.getFullYear() + 543;

  var tomorrowThaiStr = dayNum + " " + monthName + " " + thaiYear;
  var tomorrowStr = Utilities.formatDate(tomorrow, Session.getScriptTimeZone() || 'Asia/Bangkok', "yyyy-MM-dd");

  var dutyContents = [];

  for (var j = 1; j < scheduleData.length; j++) {
    var rowDate = scheduleData[j][0];
    if (!rowDate) continue;

    var scheduleDateStr = Utilities.formatDate(new Date(rowDate), Session.getScriptTimeZone() || 'Asia/Bangkok', "yyyy-MM-dd");

    if (scheduleDateStr === tomorrowStr) {
      var empId = String(scheduleData[j][1] || '').trim();
      var staffName = staffMap[empId] || '';
      if (!isTargetAlertPerson_(empId, staffName)) continue;

      var shift = String(scheduleData[j][2] || '').replace(' 800', '').replace('พิเศษ', '');
      var displayName = staffName || TARGET_ALERT_NAME;
      var imageUrl = scheduleData[j][4] || '';

      var itemBox = {
        "type": "box",
        "layout": "vertical",
        "contents": [
          { "type": "text", "text": "👤 " + displayName, "weight": "bold", "size": "sm", "color": "#115E54" },
          { "type": "text", "text": "🕒 " + shift, "size": "xs", "color": "#555555", "margin": "xs" }
        ],
        "backgroundColor": "#F4FAF8",
        "paddingAll": "10px",
        "cornerRadius": "8px"
      };

      if (imageUrl) {
        itemBox.contents.push({
          "type": "button",
          "action": { "type": "uri", "label": "🖼 ดูรูปภาพแนบ", "uri": imageUrl },
          "style": "link",
          "height": "sm",
          "margin": "xs"
        });
      }

      dutyContents.push(itemBox);
    }
  }

  if (dutyContents.length > 0) {
    sendLineFlexNotification("🔔 แจ้งเตือนตารางเวรพรุ่งนี้", tomorrowThaiStr, dutyContents, "💪 สู้ๆ ครับสำหรับวันพรุ่งนี้!");
  }
}

// 🚨 2. ฟังก์ชันแจ้งเตือน "ในวันที่มีเวรวันนี้" เฉพาะของสุกรี (Flex Message)
function sendTodayDutyReminder() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var scheduleSheet = ss.getSheetByName('Schedule');
  var masterSheet = ss.getSheetByName('Master_Data');

  if (!scheduleSheet || !masterSheet) return;
  if (!LINE_ACCESS_TOKEN || !LINE_USER_ID) return;

  var scheduleData = scheduleSheet.getDataRange().getValues();
  var masterData = masterSheet.getDataRange().getValues();

  var staffMap = {};
  for (var i = 1; i < masterData.length; i++) {
    if (masterData[i][0]) {
      staffMap[String(masterData[i][0])] = masterData[i][1];
    }
  }

  var today = new Date();

  var thaiMonths = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
  var dayNum = today.getDate();
  var monthName = thaiMonths[today.getMonth()];
  var thaiYear = today.getFullYear() + 543;

  var todayThaiStr = dayNum + " " + monthName + " " + thaiYear;
  var todayStr = Utilities.formatDate(today, Session.getScriptTimeZone() || 'Asia/Bangkok', "yyyy-MM-dd");

  var dutyContents = [];

  for (var j = 1; j < scheduleData.length; j++) {
    var rowDate = scheduleData[j][0];
    if (!rowDate) continue;

    var scheduleDateStr = Utilities.formatDate(new Date(rowDate), Session.getScriptTimeZone() || 'Asia/Bangkok', "yyyy-MM-dd");

    if (scheduleDateStr === todayStr) {
      var empId = String(scheduleData[j][1] || '').trim();
      var staffName = staffMap[empId] || '';
      if (!isTargetAlertPerson_(empId, staffName)) continue;

      var shift = String(scheduleData[j][2] || '').replace(' 800', '').replace('พิเศษ', '');
      var displayName = staffName || TARGET_ALERT_NAME;
      var imageUrl = scheduleData[j][4] || '';

      var itemBox = {
        "type": "box",
        "layout": "vertical",
        "contents": [
          { "type": "text", "text": "🚨 เวรวันนี้: " + displayName, "weight": "bold", "size": "sm", "color": "#C53030" },
          { "type": "text", "text": "🕒 " + shift, "size": "xs", "color": "#555555", "margin": "xs" }
        ],
        "backgroundColor": "#FFF5F5",
        "paddingAll": "10px",
        "cornerRadius": "8px"
      };

      if (imageUrl) {
        itemBox.contents.push({
          "type": "button",
          "action": { "type": "uri", "label": "🖼 ดูรูปภาพแนบ", "uri": imageUrl },
          "style": "link",
          "height": "sm",
          "margin": "xs"
        });
      }

      dutyContents.push(itemBox);
    }
  }

  if (dutyContents.length > 0) {
    sendLineFlexNotification("🚨 แจ้งเตือนตารางเวรประจำวันนี้", todayThaiStr, dutyContents, "💪 ขอให้ปฏิบัติหน้าที่อย่างราบรื่นครับ!");
  }
}

const EXPENSE_SHEET_NAME = 'MonthlyExpenses';

function getOrCreateExpenseSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(EXPENSE_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(EXPENSE_SHEET_NAME);
    sheet.appendRow(['YearMonth', 'Category', 'Title', 'Amount', 'Note', 'UpdatedAt']);
  }
  return sheet;
}

function getMonthlyExpenses(yearMonth) {
  const sheet = getOrCreateExpenseSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
  const targetYM = yearMonth ? String(yearMonth).trim() : 'ALL';
  const result = [];
  const tz = Session.getScriptTimeZone() || 'Asia/Bangkok';

  for (let i = 0; i < values.length; i++) {
    const rowIndex = i + 2;
    const rawYM = values[i][0];
    let ymStr = '';
    if (Object.prototype.toString.call(rawYM) === '[object Date]' && !isNaN(rawYM.getTime())) {
      ymStr = Utilities.formatDate(rawYM, tz, 'yyyy-MM');
    } else {
      ymStr = String(rawYM || '').trim();
    }

    const category = String(values[i][1] || 'ทั่วไป').trim();
    const title = String(values[i][2] || '').trim();
    const amount = parseFloat(values[i][3]) || 0;
    const note = String(values[i][4] || '').trim();

    if (!title && amount === 0) continue;
    if (targetYM !== 'ALL' && ymStr !== targetYM) continue;

    result.push({
      rowIndex: rowIndex,
      yearMonth: ymStr,
      category: category,
      title: title,
      amount: amount,
      note: note
    });
  }

  return result;
}

function saveMonthlyExpense(payload) {
  const sheet = getOrCreateExpenseSheet_();
  const rowIndex = payload && payload.rowIndex ? parseInt(payload.rowIndex, 10) : 0;
  const yearMonth = payload && payload.yearMonth ? String(payload.yearMonth).trim() : '';
  const category = payload && payload.category ? String(payload.category).trim() : 'ทั่วไป';
  const title = payload && payload.title ? String(payload.title).trim() : '';
  const amount = payload && !isNaN(parseFloat(payload.amount)) ? parseFloat(payload.amount) : 0;
  const note = payload && payload.note ? String(payload.note).trim() : '';
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');

  if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
    throw new Error('รูปแบบเดือนไม่ถูกต้อง (ต้องเป็น YYYY-MM)');
  }
  if (!title) {
    throw new Error('กรุณาระบุชื่อรายการรายจ่าย');
  }

  if (rowIndex >= 2 && rowIndex <= sheet.getLastRow()) {
    sheet.getRange(rowIndex, 1, 1, 6).setValues([[yearMonth, category, title, amount, note, nowStr]]);
  } else {
    sheet.appendRow([yearMonth, category, title, amount, note, nowStr]);
  }

  return getMonthlyExpenses('ALL');
}

function deleteMonthlyExpense(rowIndex) {
  const sheet = getOrCreateExpenseSheet_();
  const idx = parseInt(rowIndex, 10);
  if (idx >= 2 && idx <= sheet.getLastRow()) {
    sheet.deleteRow(idx);
  }
  return getMonthlyExpenses('ALL');
}

function saveMonthlyExpensesBatch(items) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('MonthlyExpenses') || ss.insertSheet('MonthlyExpenses');
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['YearMonth', 'Category', 'Title', 'Amount', 'Note', 'UpdatedAt']);
  }

  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
  const list = Array.isArray(items) ? items : [];

  list.forEach(item => {
    const ym = String(item.yearMonth || '').trim();
    const cat = String(item.category || 'อื่นๆ').trim();
    const title = String(item.title || cat).trim();
    const amt = parseFloat(item.amount) || 0;
    const note = String(item.note || '').trim();
    if (!ym || amt <= 0) return;
    sheet.appendRow([ym, cat, title, amt, note, nowStr]);
  });

  return getMonthlyExpenses('ALL');
}

/**
 * ตรวจสอบว่าวันนี้เป็นวันสุดท้ายของเดือนหรือไม่ (โซนเวลา Asia/Bangkok)
 */
function isLastDayOfMonthBangkok_(dateObj) {
  var d = dateObj ? new Date(dateObj) : new Date();
  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  var y = parseInt(Utilities.formatDate(d, tz, 'yyyy'), 10);
  var m = parseInt(Utilities.formatDate(d, tz, 'MM'), 10) - 1;
  var day = parseInt(Utilities.formatDate(d, tz, 'dd'), 10);
  var lastDay = new Date(y, m + 1, 0).getDate();
  return day === lastDay;
}

/**
 * นับจำนวนวันทำการในเดือนที่ระบุ (ไม่รวม เสาร์-อาทิตย์ และวันหยุดทั้งหมด)
 */
function countWorkingDaysForMonth_(year, monthIndex0) {
  if (typeof getWorkingDaysInMonth === 'function') {
    return getWorkingDaysInMonth(year, monthIndex0 + 1);
  }

  var holidays = getAllCombinedHolidaysForYear_(year);
  var daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  var workingDays = 0;
  var mm = String(monthIndex0 + 1).padStart(2, '0');

  for (var d = 1; d <= daysInMonth; d++) {
    var dateKey = year + '-' + mm + '-' + String(d).padStart(2, '0');
    if (isWorkingDayDateKey_(dateKey, holidays)) {
      workingDays++;
    }
  }
  return workingDays;
}

/**
 * จัดกลุ่มวันที่ลาที่ต่อเนื่องกันของประเภทเดียวกันให้อยู่ในรูปแบบช่วงวันที่ เช่น 14-15/12/2569
 */
function formatLeaveSummaryLines_(leaves) {
  if (!leaves || leaves.length === 0) return [];

  var groups = [];
  leaves.forEach(function(item) {
    var parts = String(item.date || '').split('-');
    if (parts.length !== 3) {
      groups.push({
        leaveType: item.leaveType,
        startDate: null,
        endDate: null,
        rawText: item.date
      });
      return;
    }

    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    var curDateObj = new Date(y, m - 1, d);
    var prevDayObj = new Date(y, m - 1, d - 1);

    var lastGroup = groups.length > 0 ? groups[groups.length - 1] : null;
    if (
      lastGroup &&
      lastGroup.endDateObj &&
      lastGroup.leaveType === item.leaveType &&
      lastGroup.buddhistYear === (y + 543) &&
      lastGroup.month === m &&
      lastGroup.endDateObj.getTime() === prevDayObj.getTime()
    ) {
      lastGroup.endDay = d;
      lastGroup.endDateObj = curDateObj;
    } else {
      groups.push({
        leaveType: item.leaveType,
        startDay: d,
        endDay: d,
        month: m,
        buddhistYear: y + 543,
        endDateObj: curDateObj
      });
    }
  });

  return groups.map(function(g) {
    if (g.rawText) {
      return '- ' + g.leaveType + ' ' + g.rawText;
    }
    var mm = String(g.month).padStart(2, '0');
    var datePart = (g.startDay === g.endDay)
      ? (g.startDay + '/' + mm + '/' + g.buddhistYear)
      : (g.startDay + '-' + g.endDay + '/' + mm + '/' + g.buddhistYear);
    return '- ' + g.leaveType + ' ' + datePart;
  });
}

/**
 * อ่านรายการวันลาเฉพาะของสุกรีจากชีต Schedule พร้อมวันที่
 * และระบุว่าวันลานั้นตรงกับวันทำการหรือไม่ (isWorkingDay)
 */
function getLeaveRecordsForYearMonth_(year, monthIndex0) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var scheduleSheet = ss.getSheetByName('Schedule') || ss.getSheets()[0];
  if (!scheduleSheet || scheduleSheet.getLastRow() < 2) return [];

  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  var targetPrefix = year + '-' + String(monthIndex0 + 1).padStart(2, '0');
  var holidaysMap = (typeof getAllCombinedHolidaysForYear_ === 'function')
    ? getAllCombinedHolidaysForYear_(year)
    : {};

  var staffMap = {};
  var masterSheet = ss.getSheetByName('Master_Data') || ss.getSheetByName('Staff') || ss.getSheetByName('Employees') || ss.getSheetByName('พนักงาน');
  if (masterSheet && masterSheet.getLastRow() >= 2) {
    var sRows = masterSheet.getRange(2, 1, masterSheet.getLastRow() - 1, Math.min(3, masterSheet.getLastColumn())).getValues();
    sRows.forEach(function(r) {
      var id = String(r[0] || '').trim();
      var nm = String(r[1] || '').trim();
      if (id) staffMap[id] = nm || id;
    });
  }

  var rows = scheduleSheet.getRange(2, 1, scheduleSheet.getLastRow() - 1, Math.min(6, scheduleSheet.getLastColumn())).getValues();
  var results = [];
  var seenDateLeave = {};

  rows.forEach(function(r) {
    var rawDate = r[0];
    if (!rawDate) return;

    var dateStr = '';
    if (Object.prototype.toString.call(rawDate) === '[object Date]' && !isNaN(rawDate.getTime())) {
      dateStr = Utilities.formatDate(rawDate, tz, 'yyyy-MM-dd');
    } else {
      dateStr = String(rawDate).trim().substring(0, 10);
    }

    if (!dateStr || dateStr.indexOf(targetPrefix) !== 0) return;

    var empId = String(r[1] || '').trim();
    var empName = staffMap[empId] || '';
    if (!isTargetAlertPerson_(empId, empName)) return;

    var shiftText = String(r[2] || '').trim();
    var isLeave = (
      shiftText.indexOf('ลาพักผ่อน') !== -1 ||
      shiftText.indexOf('ลาป่วย') !== -1 ||
      shiftText.indexOf('ลากิจ') !== -1
    );

    if (isLeave) {
      var dedupKey = dateStr + '|' + shiftText;
      if (seenDateLeave[dedupKey]) return;
      seenDateLeave[dedupKey] = true;

      results.push({
        date: dateStr,
        empId: empId,
        empName: empName || TARGET_ALERT_NAME,
        leaveType: shiftText,
        isWorkingDay: isWorkingDayDateKey_(dateStr, holidaysMap)
      });
    }
  });

  results.sort(function(a, b) {
    return a.date.localeCompare(b.date);
  });

  return results;
}

/**
 * สร้างข้อความสรุปวันทำการสุทธิ (หักวันลาที่ตรงกับวันทำการแล้ว) และวันลาเฉพาะของสุกรี
 * รูปแบบ:
 * - ชื่อสุกรี มามะแตฮะ  
 * - วันทำการ 17 วัน
 * - ลาพักผ่อน 14-15/12/2569 
 * ลงในระบบเรียบร้อยแล้วครับ
 */
function buildEndOfMonthSummaryMessage_(year, monthIndex0) {
  var baseWorkingDays = countWorkingDaysForMonth_(year, monthIndex0);
  var leaves = getLeaveRecordsForYearMonth_(year, monthIndex0);

  var workingLeaveDates = {};
  leaves.forEach(function(item) {
    if (item.isWorkingDay) {
      workingLeaveDates[item.date] = true;
    }
  });
  var deductedWorkingDays = Object.keys(workingLeaveDates).length;
  var netWorkingDays = Math.max(0, baseWorkingDays - deductedWorkingDays);

  var lines = [
    '- ชื่อ' + TARGET_ALERT_NAME + '  ',
    '- วันทำการ ' + netWorkingDays + ' วัน'
  ];

  var leaveLines = formatLeaveSummaryLines_(leaves);
  if (leaveLines.length > 0) {
    leaveLines.forEach(function(lineText) {
      lines.push(lineText + ' ');
    });
  }

  lines.push('ลงในระบบเรียบร้อยแล้วครับ');

  return lines.join('\n');
}

/**
 * ส่งข้อความไปยัง LINE Messaging API
 */
function pushLineTextMessage_(text) {
  if (typeof LINE_ACCESS_TOKEN === 'undefined' || !LINE_ACCESS_TOKEN) {
    throw new Error('ไม่พบค่า LINE_ACCESS_TOKEN');
  }
  if (typeof LINE_USER_ID === 'undefined' || !LINE_USER_ID) {
    throw new Error('ไม่พบค่า LINE_USER_ID');
  }

  var url = 'https://api.line.me/v2/bot/message/push';
  var payload = {
    to: LINE_USER_ID,
    messages: [
      {
        type: 'text',
        text: text
      }
    ]
  };

  var options = {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + LINE_ACCESS_TOKEN
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  var res = UrlFetchApp.fetch(url, options);
  var code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('LINE API ตอบกลับ HTTP ' + code + ': ' + res.getContentText());
  }
  return true;
}

/**
 * ฟังก์ชันหลักสำหรับ Trigger รายวันเวลา 08:30 น.
 * จะส่งข้อความเฉพาะวันที่เป็นวันสุดท้ายของเดือน
 */
function sendEndOfMonthLineAlert() {
  var now = new Date();
  if (!isLastDayOfMonthBangkok_(now)) {
    return 'วันนี้ไม่ใช่วันสุดท้ายของเดือน จึงยังไม่ส่งข้อความ';
  }

  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  var year = parseInt(Utilities.formatDate(now, tz, 'yyyy'), 10);
  var monthIndex0 = parseInt(Utilities.formatDate(now, tz, 'MM'), 10) - 1;

  var msg = buildEndOfMonthSummaryMessage_(year, monthIndex0);
  pushLineTextMessage_(msg);
  return 'ส่งแจ้งเตือนสิ้นเดือนเข้า LINE เรียบร้อยแล้ว';
}

/**
 * ฟังก์ชันทดสอบส่งข้อความสรุปของเดือนปัจจุบันทันที (ไม่ต้องรอสิ้นเดือน)
 */
function testSendEndOfMonthSummary() {
  var now = new Date();
  var tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  var year = parseInt(Utilities.formatDate(now, tz, 'yyyy'), 10);
  var monthIndex0 = parseInt(Utilities.formatDate(now, tz, 'MM'), 10) - 1;

  var msg = buildEndOfMonthSummaryMessage_(year, monthIndex0);
  pushLineTextMessage_(msg);
  return msg;
}

/**
 * สร้าง Time-driven Trigger ให้รันทุกวันเวลา 08:30 น.
 * รันฟังก์ชันนี้ 1 ครั้งเพื่อติดตั้งตัวตั้งเวลา
 */
function setupEndOfMonthLineTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function(t) {
    if (t.getHandlerFunction() === 'sendEndOfMonthLineAlert') {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger('sendEndOfMonthLineAlert')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .inTimezone('Asia/Bangkok')
    .nearMinute(30)
    .create();

  return 'ติดตั้ง Trigger เรียบร้อย: รันทุกวันเวลา 08:30 น. (ส่งเฉพาะวันสิ้นเดือน)';
}