const INTERNET_LINE_TOKEN = 'z5+hbbTLfDM4XmOJ3dnDNejqM12z/Ozh8lDM9sAcubtFHrdzputMWHvwvm4Uch03BLpAAESVM7Rw5/C2Krn2yO7N929Mxu2jE0/MUzaABsrfSjy6ayJIEiBsDPTJpIkyq+paZr1UtYlXBpLDK55dXQdB04t89/1O/w1cDnyilFU=';
const INTERNET_LINE_TARGET_ID = 'Cedf0f73063dc7eaa0acda90cdcb36aa3';
const INTERNET_SHEET_NAME = 'InternetPlans';
const DEFAULT_INTERNET_ALERT_TIME_GS = '08:00';

function getOrCreateInternetSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(INTERNET_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(INTERNET_SHEET_NAME);
    sheet.appendRow([
      'ชื่อแพ็กเกจ',
      'ค่าบริการ (บาท)',
      'วันที่ต่อเน็ต (1-31)',
      'แจ้งเตือนล่วงหน้า (วัน)',
      'เดือนที่ต่อ (ALL/YYYY-MM)',
      'เวลาแจ้งเตือน (HH:mm)'
    ]);
  } else {
    if (sheet.getLastColumn() < 5) {
      sheet.getRange(1, 5).setValue('เดือนที่ต่อ (ALL/YYYY-MM)');
    }
    if (sheet.getLastColumn() < 6) {
      sheet.getRange(1, 6).setValue('เวลาแจ้งเตือน (HH:mm)');
    }
  }
  return sheet;
}

function normalizeMonthKey_(rawVal) {
  if (!rawVal) return 'ALL';
  if (Object.prototype.toString.call(rawVal) === '[object Date]' && !isNaN(rawVal.getTime())) {
    const tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
    return Utilities.formatDate(rawVal, tz, 'yyyy-MM');
  }
  const str = String(rawVal).trim();
  if (!str || str.toUpperCase() === 'ALL' || str === 'ทุกเดือน') return 'ALL';
  if (/^\d{4}-\d{2}$/.test(str)) return str;
  const ymMatch = str.match(/^(\d{4})[-/](\d{1,2})/);
  if (ymMatch) {
    return `${ymMatch[1]}-${String(parseInt(ymMatch[2], 10)).padStart(2, '0')}`;
  }
  return 'ALL';
}

function normalizeAlertTime_(rawVal) {
  if (!rawVal) return DEFAULT_INTERNET_ALERT_TIME_GS;
  if (Object.prototype.toString.call(rawVal) === '[object Date]' && !isNaN(rawVal.getTime())) {
    const tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
    return Utilities.formatDate(rawVal, tz, 'HH:mm');
  }
  const str = String(rawVal).trim();
  const match = str.match(/^(\d{1,2})[:.](\d{2})/);
  if (!match) return DEFAULT_INTERNET_ALERT_TIME_GS;
  const hours = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const minutes = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function isPlanActiveInMonth_(targetMonthVal, year, monthIndex0) {
  const key = normalizeMonthKey_(targetMonthVal);
  if (key === 'ALL') return true;
  const expectedKey = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
  return key === expectedKey;
}

function getInternetPlans() {
  const sheet = getOrCreateInternetSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const lastCol = Math.max(6, sheet.getLastColumn());
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const list = [];
  rows.forEach((row, idx) => {
    const planName = String(row[0] || '').trim();
    if (!planName) return;
    const amount = Number(row[1]) || 0;
    const renewDay = parseInt(row[2], 10) || 1;
    const advanceDays = isNaN(parseInt(row[3], 10)) ? 3 : parseInt(row[3], 10);
    const targetMonth = normalizeMonthKey_(row[4]);
    const alertTime = normalizeAlertTime_(row[5]);
    list.push({
      rowIndex: idx + 2,
      planName: planName,
      amount: amount,
      renewDay: renewDay,
      advanceDays: advanceDays,
      targetMonth: targetMonth,
      alertTime: alertTime
    });
  });
  return list;
}

function saveInternetPlan(payload) {
  const sheet = getOrCreateInternetSheet_();
  const planName = String((payload && payload.planName) || '').trim();
  const amount = Math.max(0, Number((payload && payload.amount) || 0));
  const renewDay = Math.min(31, Math.max(1, parseInt((payload && payload.renewDay) || 1, 10)));
  const advanceDays = Math.max(0, parseInt((payload && payload.advanceDays) || 0, 10));
  const targetMonth = normalizeMonthKey_(payload && payload.targetMonth);
  const alertTime = normalizeAlertTime_(payload && payload.alertTime);
  const rowIndex = payload && payload.rowIndex ? parseInt(payload.rowIndex, 10) : 0;

  if (!planName) {
    throw new Error('กรุณาระบุชื่อแพ็กเกจเน็ต');
  }

  const values = [[planName, amount, renewDay, advanceDays, targetMonth, alertTime]];
  if (rowIndex >= 2 && rowIndex <= sheet.getLastRow()) {
    sheet.getRange(rowIndex, 1, 1, 6).setValues(values);
  } else {
    sheet.appendRow(values[0]);
  }
  return getInternetPlans();
}

function deleteInternetPlan(rowIndex) {
  const sheet = getOrCreateInternetSheet_();
  const idx = parseInt(rowIndex, 10);
  if (idx >= 2 && idx <= sheet.getLastRow()) {
    sheet.deleteRow(idx);
  }
  return getInternetPlans();
}

function checkMonthlyInternetRenewal() {
  const sheet = getOrCreateInternetSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  const tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const lastCol = Math.max(6, sheet.getLastColumn());
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const alerts = [];

  rows.forEach((row) => {
    const planName = String(row[0] || '').trim();
    const amount = Number(row[1]) || 0;
    const renewDay = parseInt(row[2], 10);
    const advanceDays = isNaN(parseInt(row[3], 10)) ? 3 : parseInt(row[3], 10);
    const monthKey = normalizeMonthKey_(row[4]);
    const alertTime = normalizeAlertTime_(row[5]);

    if (!planName || isNaN(renewDay) || renewDay < 1 || renewDay > 31) return;

    let targetDate = null;
    if (monthKey === 'ALL') {
      const currentMonthDate = getSafeMonthDate(today.getFullYear(), today.getMonth(), renewDay);
      targetDate = currentMonthDate < today
        ? getSafeMonthDate(today.getFullYear(), today.getMonth() + 1, renewDay)
        : currentMonthDate;
    } else {
      const [yStr, mStr] = monthKey.split('-');
      const y = parseInt(yStr, 10);
      const m0 = parseInt(mStr, 10) - 1;
      if (isNaN(y) || isNaN(m0) || m0 < 0 || m0 > 11) return;
      targetDate = getSafeMonthDate(y, m0, renewDay);
      if (targetDate < today) return;
    }

    const diffDays = Math.round((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === advanceDays || diffDays === 0) {
      const formattedDate = Utilities.formatDate(targetDate, tz, 'dd/MM/yyyy');
      const statusLabel = diffDays === 0 ? 'ครบกำหนดต่อเน็ตวันนี้!' : `เหลืออีก ${diffDays} วันถึงวันต่อเน็ต`;
      alerts.push(
        `• ${planName}\n  ยอดชำระ: ${amount.toLocaleString()} บาท\n  วันต่อเน็ต: ${formattedDate} (${statusLabel})\n  เวลาแจ้งเตือน: ${alertTime} น.`
      );
    }
  });

  if (alerts.length > 0) {
    const message = `📶 แจ้งเตือนต่อเน็ตประจำเดือน\n\n${alerts.join('\n\n')}`;
    sendInternetLinePush(message);
  }
}

function testSendInternetLineAlert() {
  const sheet = getOrCreateInternetSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    sendInternetLinePush('📶 ทดสอบแจ้งเตือนต่อเน็ต: ยังไม่มีข้อมูลแพ็กเกจในชีต InternetPlans');
    return 'ส่งข้อความทดสอบแล้ว (ยังไม่มีรายการแพ็กเกจ)';
  }

  const lastCol = Math.max(6, sheet.getLastColumn());
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const lines = rows
    .filter((r) => String(r[0] || '').trim() !== '')
    .map((r) => {
      const mKey = normalizeMonthKey_(r[4]);
      const alertTime = normalizeAlertTime_(r[5]);
      const monthNote = mKey === 'ALL' ? 'ทุกเดือน' : `เฉพาะ ${formatThaiMonthKey_(mKey)}`;
      return `• ${String(r[0]).trim()} — ${Number(r[1] || 0).toLocaleString()} บาท (วันที่ ${parseInt(r[2], 10) || '-'} • เวลา ${alertTime} น. • ${monthNote})`;
    });

  sendInternetLinePush(`📶 [ทดสอบ] รายการต่อเน็ตประจำเดือน\n\n${lines.join('\n')}`);
  return 'ส่งข้อความแจ้งเตือนทดสอบเข้า LINE แล้ว';
}

function formatThaiMonthKey_(ymKey) {
  const thaiMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const parts = String(ymKey || '').split('-');
  if (parts.length !== 2) return ymKey;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(y) || isNaN(m) || m < 1 || m > 12) return ymKey;
  return `${thaiMonths[m - 1]} ${y + 543}`;
}

function getInternetRenewalCalendarItems(year, monthIndex0) {
  const sheet = getOrCreateInternetSheet_();
  if (sheet.getLastRow() < 2) return [];

  const lastCol = Math.max(6, sheet.getLastColumn());
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastCol).getValues();
  const tz = Session.getScriptTimeZone() || 'Asia/Bangkok';
  const items = [];

  rows.forEach((row) => {
    const planName = String(row[0] || '').trim();
    const amount = Number(row[1]) || 0;
    const renewDay = parseInt(row[2], 10);
    const advanceDays = isNaN(parseInt(row[3], 10)) ? 3 : parseInt(row[3], 10);
    const targetMonth = normalizeMonthKey_(row[4]);
    const alertTime = normalizeAlertTime_(row[5]);

    if (!planName || isNaN(renewDay) || renewDay < 1 || renewDay > 31) return;
    if (!isPlanActiveInMonth_(targetMonth, year, monthIndex0)) return;

    const targetDate = getSafeMonthDate(year, monthIndex0, renewDay);
    const dateStr = Utilities.formatDate(targetDate, tz, 'yyyy-MM-dd');

    items.push({
      date: dateStr,
      planName: planName,
      amount: amount,
      advanceDays: advanceDays,
      targetMonth: targetMonth,
      alertTime: alertTime
    });
  });

  return items;
}

function syncInternetPlansToGoogleCalendar() {
  const sheet = getOrCreateInternetSheet_();
  if (sheet.getLastRow() < 2) {
    return 0;
  }

  const calendar = CalendarApp.getDefaultCalendar();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const lastCol = Math.max(6, sheet.getLastColumn());
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastCol).getValues();
  const monthsToSync = [
    { year: today.getFullYear(), monthIndex0: today.getMonth() },
    { year: today.getFullYear(), monthIndex0: today.getMonth() + 1 }
  ];

  let createdCount = 0;

  rows.forEach((row) => {
    const planName = String(row[0] || '').trim();
    const amount = Number(row[1]) || 0;
    const renewDay = parseInt(row[2], 10);
    const advanceDays = isNaN(parseInt(row[3], 10)) ? 3 : parseInt(row[3], 10);
    const targetMonth = normalizeMonthKey_(row[4]);
    const alertTime = normalizeAlertTime_(row[5]);

    if (!planName || isNaN(renewDay) || renewDay < 1 || renewDay > 31) return;

    monthsToSync.forEach((m) => {
      if (!isPlanActiveInMonth_(targetMonth, m.year, m.monthIndex0)) return;

      const eventDate = getSafeMonthDate(m.year, m.monthIndex0, renewDay);
      const title = `📶 ต่อเน็ต: ${planName} (${amount.toLocaleString()} ฿)`;
      const description = `แพ็กเกจ: ${planName}\nยอดชำระ: ${amount.toLocaleString()} บาท\nตั้งแจ้งเตือนล่วงหน้า: ${advanceDays} วัน\nเวลาแจ้งเตือน: ${alertTime} น.`;

      const startOfDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate(), 0, 0, 0);
      const endOfDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate(), 23, 59, 59);
      const existingEvents = calendar.getEvents(startOfDay, endOfDay, { search: planName });

      const alreadyExists = existingEvents.some((ev) => ev.getTitle() === title);
      if (!alreadyExists) {
        const createdEvent = calendar.createAllDayEvent(title, eventDate, { description: description });
        if (advanceDays > 0) {
          createdEvent.addPopupReminder(advanceDays * 24 * 60);
        }
        createdEvent.addPopupReminder(0);
        createdCount++;
      }
    });
  });

  return createdCount;
}

function getSafeMonthDate(year, monthIndex0, day) {
  const maxDay = new Date(year, monthIndex0 + 1, 0).getDate();
  const d = new Date(year, monthIndex0, Math.min(day, maxDay));
  d.setHours(0, 0, 0, 0);
  return d;
}

function sendInternetLinePush(text) {
  if (!INTERNET_LINE_TOKEN || !INTERNET_LINE_TARGET_ID) {
    Logger.log('กรุณากรอก INTERNET_LINE_TOKEN และ INTERNET_LINE_TARGET_ID ก่อนครับ');
    return;
  }

  UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + INTERNET_LINE_TOKEN
    },
    payload: JSON.stringify({
      to: INTERNET_LINE_TARGET_ID,
      messages: [{ type: 'text', text: text }]
    }),
    muteHttpExceptions: true
  });
}
/**
 * =========================================================
 * ตัวตรวจเช็กเวลาแจ้งเตือนแพ็กเกจเน็ตและส่ง LINE อัตโนมัติ
 * (ตั้งชื่อแยกและเชื่อมต่อกับค่า/ฟังก์ชันเดิมใน InternetAlert.gs)
 * =========================================================
 */
const INTERNET_TIME_ALERT_CFG = Object.freeze({
  TIMEZONE: 'Asia/Bangkok',
  DEFAULT_SHEET_NAME: 'InternetPlans',
  FALLBACK_TIME: (typeof DEFAULT_INTERNET_ALERT_TIME_GS !== 'undefined' && DEFAULT_INTERNET_ALERT_TIME_GS)
    ? String(DEFAULT_INTERNET_ALERT_TIME_GS)
    : '08:00',
  TRIGGER_WINDOW_MINUTES: 20,
  SENT_PROP_PREFIX: 'INET_TIME_SENT_V1_',
  HANDLER_FN: 'runInternetTimeBasedAlerts',
  SETUP_FN: 'installInternetTimeAlertTrigger15m'
});

/**
 * แปลงค่าเวลา (Date / String / ตัวเลข) ให้เป็นรูปแบบ HH:mm
 */
function normalizeInternetAlertHHMM_(rawValue) {
  const fallback = INTERNET_TIME_ALERT_CFG.FALLBACK_TIME || '08:00';
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return fallback;
  }
  if (Object.prototype.toString.call(rawValue) === '[object Date]' && !isNaN(rawValue.getTime())) {
    return Utilities.formatDate(rawValue, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'HH:mm');
  }
  const text = String(rawValue).trim();
  const colonOrDot = text.match(/(\d{1,2})[:.](\d{2})/);
  if (colonOrDot) {
    const hh = Math.min(23, Math.max(0, parseInt(colonOrDot[1], 10)));
    const mm = Math.min(59, Math.max(0, parseInt(colonOrDot[2], 10)));
    return ('0' + hh).slice(-2) + ':' + ('0' + mm).slice(-2);
  }
  if (/^\d{4}$/.test(text)) {
    const hh = Math.min(23, Math.max(0, parseInt(text.slice(0, 2), 10)));
    const mm = Math.min(59, Math.max(0, parseInt(text.slice(2, 4), 10)));
    return ('0' + hh).slice(-2) + ':' + ('0' + mm).slice(-2);
  }
  return fallback;
}

/**
 * หาวันที่ต่อเน็ตในเดือนที่กำหนด โดยใช้ getSafeMonthDate เดิมหากมีอยู่
 */
function resolveSafeRenewDate_(year, monthIndex0, renewDay) {
  if (typeof getSafeMonthDate === 'function') {
    return getSafeMonthDate(year, monthIndex0, renewDay);
  }
  const dayNum = Math.min(31, Math.max(1, parseInt(renewDay, 10) || 1));
  const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
  const d = new Date(year, monthIndex0, Math.min(dayNum, lastDay));
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * อ่านรายการแพ็กเกจเน็ตจากชีตพร้อมคอลัมน์เวลาแจ้งเตือน
 */
function readInternetPlansWithAlertTime_() {
  const sheetName = (typeof INTERNET_SHEET_NAME !== 'undefined' && INTERNET_SHEET_NAME)
    ? String(INTERNET_SHEET_NAME)
    : INTERNET_TIME_ALERT_CFG.DEFAULT_SHEET_NAME;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return [];
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const numCols = Math.max(6, sheet.getLastColumn());
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, numCols).getValues();

  return values
    .map(function (row, i) {
      return {
        rowIndex: i + 2,
        planName: String(row[0] || '').trim(),
        amount: Number(row[1] || 0),
        renewDay: Number(row[2] || 1),
        advanceDays: Number(row[3] || 0),
        targetMonth: String(row[4] || 'ALL').trim() || 'ALL',
        alertTime: normalizeInternetAlertHHMM_(row[5])
      };
    })
    .filter(function (item) {
      return item.planName !== '';
    });
}

/**
 * ตรวจว่าวันนี้ตรงกับวันต่อเน็ตหรืออยู่ในช่วงวันเตือนล่วงหน้าหรือไม่
 */
function isInternetPlanDueOnDate_(plan, currentDate) {
  const currentYM = Utilities.formatDate(currentDate, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM');
  const rawMonth = plan.targetMonth;

  if (rawMonth !== null && rawMonth !== undefined && String(rawMonth).trim() !== '') {
    let normalizedMonth = '';

    if (Object.prototype.toString.call(rawMonth) === '[object Date]' && !isNaN(rawMonth.getTime())) {
      normalizedMonth = Utilities.formatDate(rawMonth, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM');
    } else {
      const strMonth = String(rawMonth).trim();
      if (strMonth.toUpperCase() === 'ALL') {
        normalizedMonth = 'ALL';
      } else if (/^\d{4}-\d{2}$/.test(strMonth)) {
        normalizedMonth = strMonth;
      } else {
        const parsedDate = new Date(strMonth);
        if (!isNaN(parsedDate.getTime())) {
          normalizedMonth = Utilities.formatDate(parsedDate, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM');
        } else {
          normalizedMonth = strMonth;
        }
      }
    }

    if (normalizedMonth !== 'ALL' && normalizedMonth !== currentYM) {
      return false;
    }
  }

  const todayStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
  const renewDate = resolveSafeRenewDate_(currentDate.getFullYear(), currentDate.getMonth(), plan.renewDay);
  const diffDays = Math.round((renewDate.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
  const leadDays = Math.max(0, parseInt(plan.advanceDays, 10) || 0);

  return diffDays === 0 || (diffDays > 0 && diffDays <= leadDays);
}

/**
 * ตรวจว่าเวลาปัจจุบันอยู่ในหน้าต่างเวลาแจ้งเตือนของแพ็กเกจนั้นหรือไม่
 */
function isInternetAlertTimeWindow_(hhmm, currentDate) {
  const parts = String(hhmm || INTERNET_TIME_ALERT_CFG.FALLBACK_TIME).split(':');
  const targetMin = (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
  const nowMin = currentDate.getHours() * 60 + currentDate.getMinutes();
  const elapsed = nowMin - targetMin;
  const windowMin = Math.max(1, Number(INTERNET_TIME_ALERT_CFG.TRIGGER_WINDOW_MINUTES) || 15);

  return elapsed >= 0 && elapsed < windowMin;
}

/**
 * ส่งข้อความ LINE โดยใช้ sendInternetLinePush เดิมหากมี หรือใช้ Token/Target ID ที่กำหนด
 */
function dispatchInternetAlertLineMessage_(messageText) {
  if (typeof sendInternetLinePush === 'function') {
    sendInternetLinePush(messageText);
    return;
  }

  const props = PropertiesService.getScriptProperties();
  const token = (typeof INTERNET_LINE_TOKEN !== 'undefined' && INTERNET_LINE_TOKEN)
    ? INTERNET_LINE_TOKEN
    : props.getProperty('INTERNET_LINE_TOKEN');
  const targetId = (typeof INTERNET_LINE_TARGET_ID !== 'undefined' && INTERNET_LINE_TARGET_ID)
    ? INTERNET_LINE_TARGET_ID
    : props.getProperty('INTERNET_LINE_TARGET_ID');

  if (!token || !targetId) {
    throw new Error('ไม่พบ INTERNET_LINE_TOKEN หรือ INTERNET_LINE_TARGET_ID');
  }

  const resp = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + token
    },
    payload: JSON.stringify({
      to: targetId,
      messages: [{ type: 'text', text: messageText }]
    }),
    muteHttpExceptions: true
  });

  const statusCode = resp.getResponseCode();
  if (statusCode < 200 || statusCode >= 300) {
    throw new Error('LINE Push Error ' + statusCode + ': ' + resp.getContentText());
  }
}

/**
 * ฟังก์ชันหลักสำหรับผูกกับ Time-driven Trigger ทุก 15 นาที
 */
function runInternetTimeBasedAlerts() {
  const now = new Date();
  const dateStr = Utilities.formatDate(now, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM-dd');
  const props = PropertiesService.getScriptProperties();
  const plans = readInternetPlansWithAlertTime_();

  const dueNow = plans.filter(function (plan) {
    const timeHHMM = normalizeInternetAlertHHMM_(plan.alertTime);
    if (!isInternetPlanDueOnDate_(plan, now)) return false;
    if (!isInternetAlertTimeWindow_(timeHHMM, now)) return false;

    const sentKey = INTERNET_TIME_ALERT_CFG.SENT_PROP_PREFIX + dateStr + '_row' + plan.rowIndex + '_' + timeHHMM.replace(':', '');
    return !props.getProperty(sentKey);
  });

  if (dueNow.length === 0) {
    return { sent: 0, checkedAt: Utilities.formatDate(now, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss') };
  }

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  dueNow.forEach(function (plan) {
    const timeHHMM = normalizeInternetAlertHHMM_(plan.alertTime);
    const renewDate = resolveSafeRenewDate_(now.getFullYear(), now.getMonth(), plan.renewDay);
    const daysRemaining = Math.round((renewDate.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
    const statusLabel = daysRemaining === 0 ? 'วันนี้คือวันต่อเน็ต!' : ('อีก ' + daysRemaining + ' วันจะถึงวันต่อเน็ต');

    const text = [
      '📶 แจ้งเตือนแพ็กเกจเน็ต',
      'แพ็กเกจ: ' + plan.planName,
      'ยอดชำระ: ' + Number(plan.amount || 0).toLocaleString() + ' บาท',
      'วันต่อ: วันที่ ' + plan.renewDay + ' (' + statusLabel + ')',
      'เวลาแจ้งเตือน: ' + timeHHMM + ' น.'
    ].join('\n');

    dispatchInternetAlertLineMessage_(text);

    const sentKey = INTERNET_TIME_ALERT_CFG.SENT_PROP_PREFIX + dateStr + '_row' + plan.rowIndex + '_' + timeHHMM.replace(':', '');
    props.setProperty(sentKey, Utilities.formatDate(now, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'));
  });

  return { sent: dueNow.length, checkedAt: Utilities.formatDate(now, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss') };
}

/**
 * สร้าง Time-driven Trigger แบบทุก 15 นาที (กดเรียกใช้ 1 ครั้งใน Apps Script)
 */
function installInternetTimeAlertTrigger15m() {
  const allTriggers = ScriptApp.getProjectTriggers();
  allTriggers.forEach(function (trigger) {
    if (trigger.getHandlerFunction() === INTERNET_TIME_ALERT_CFG.HANDLER_FN) {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger(INTERNET_TIME_ALERT_CFG.HANDLER_FN)
    .timeBased()
    .everyMinutes(15)
    .create();
}
/**
 * ทดสอบส่งข้อความเข้า LINE ตรงๆ เพื่อเช็ก Token และ Target ID
 */
function testSendInternetAlertDirectNow() {
  const sampleText = [
    '📶 [ทดสอบ] แจ้งเตือนแพ็กเกจเน็ต',
    'แพ็กเกจ: ทดสอบแพ็กเกจรายเดือน',
    'ยอดชำระ: 299 บาท',
    'วันต่อ: วันที่ 10 (อีก 4 วันจะถึงวันต่อเน็ต)',
    'เวลาแจ้งเตือน: 09:30 น.'
  ].join('\n');

  dispatchInternetAlertLineMessage_(sampleText);
  Logger.log('ส่งข้อความทดสอบเข้า LINE สำเร็จแล้ว');
  return { ok: true, sentAt: new Date().toISOString() };
}

/**
 * ทดสอบรันตัวเช็กเวลาจริง (runInternetTimeBasedAlerts) และดูผลลัพธ์ใน Execution Log
 */
function testRunInternetTimeBasedAlertsNow() {
  const res = runInternetTimeBasedAlerts();
  Logger.log('ผลลัพธ์ runInternetTimeBasedAlerts: ' + JSON.stringify(res));
  return res;
}

/**
 * ล้างคีย์กันส่งซ้ำของวันนี้ (ใช้กรณีต้องการทดสอบส่งซ้ำในวัน/เวลาเดิม)
 */
function clearTodayInternetSentKeys() {
  const props = PropertiesService.getScriptProperties();
  const todayStr = Utilities.formatDate(new Date(), INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM-dd');
  const prefix = INTERNET_TIME_ALERT_CFG.SENT_PROP_PREFIX + todayStr + '_';
  const all = props.getProperties();
  let removed = 0;

  Object.keys(all).forEach(function (k) {
    if (k.indexOf(prefix) === 0) {
      props.deleteProperty(k);
      removed++;
    }
  });

  Logger.log('ล้างคีย์กันส่งซ้ำของวันนี้แล้วจำนวน: ' + removed);
  return { removed: removed, date: todayStr };
}
/**
 * ตรวจสอบสถานะการเข้าเงื่อนไขของทุกแพ็กเกจเน็ต ณ เวลาปัจจุบันแบบละเอียด
 */
function debugInternetTimeAlertState() {
  const now = new Date();
  const dateStr = Utilities.formatDate(now, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'yyyy-MM-dd');
  const timeNowStr = Utilities.formatDate(now, INTERNET_TIME_ALERT_CFG.TIMEZONE, 'HH:mm');
  const props = PropertiesService.getScriptProperties();
  const plans = readInternetPlansWithAlertTime_();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const report = plans.map(function (plan) {
    const timeHHMM = normalizeInternetAlertHHMM_(plan.alertTime);
    const renewDate = resolveSafeRenewDate_(now.getFullYear(), now.getMonth(), plan.renewDay);
    const diffDays = Math.round((renewDate.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
    const dueOk = isInternetPlanDueOnDate_(plan, now);
    const timeOk = isInternetAlertTimeWindow_(timeHHMM, now);
    const sentKey = INTERNET_TIME_ALERT_CFG.SENT_PROP_PREFIX + dateStr + '_row' + plan.rowIndex + '_' + timeHHMM.replace(':', '');
    const alreadySent = Boolean(props.getProperty(sentKey));

    return {
      row: plan.rowIndex,
      name: plan.planName,
      renewDay: plan.renewDay,
      advanceDays: plan.advanceDays,
      targetMonth: plan.targetMonth,
      diffDaysToRenew: diffDays,
      alertTime: timeHHMM,
      nowTime: timeNowStr,
      dueOk: dueOk,
      timeOk: timeOk,
      alreadySent: alreadySent
    };
  });

  Logger.log('เวลาปัจจุบัน: ' + dateStr + ' ' + timeNowStr);
  Logger.log('รายละเอียดแต่ละแพ็กเกจ: ' + JSON.stringify(report, null, 2));
  return report;
}
/**
 * จุดรับคำสั่งจาก GitHub Actions เพื่อรันตรวจเช็กและส่งแจ้งเตือนแพ็กเกจเน็ต
 */
function doPost(e) {
  try {
    const props = PropertiesService.getScriptProperties();
    const expectedKey = props.getProperty('GITHUB_ALERT_KEY') || '';
    const body = (e && e.postData && e.postData.contents) ? JSON.parse(e.postData.contents) : {};
    const providedKey = String(body.key || (e && e.parameter && e.parameter.key) || '');

    if (expectedKey && providedKey !== expectedKey) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'Unauthorized' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const result = runInternetTimeBasedAlerts();
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, result: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}