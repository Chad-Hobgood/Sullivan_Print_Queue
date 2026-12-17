/**
 * Builds matching plain-text and HTML notifications without sending email.
 * 'completed' selects pickup policy; other supplied statuses use the flag path.
 * Flagged messages read C5:C and C18 live and may throw if toolsSheet is missing.
 * @param {string} status Lowercase notification type supplied by queue handlers.
 * @param {Array<*>} rowData Source snapshot with the flag reason in L (index 11).
 * @param {GoogleAppsScript.Spreadsheet.Sheet} toolsSheet Automation_Tools configuration.
 * @return {{subject: string, body: string, htmlBody: string}} MailApp message content.
 */
function buildPrintNotification_(status, rowData, toolsSheet) {
  const completed = status === 'completed';
  const contactEmail = 'eng-vil-lab-gradasst@ncsu.edu';
  let subject, heading, introduction, detailTitle, detailText, nextSteps;

  if (completed) {
    subject = 'Your 3D Print Is Ready for Pickup, Please Collect Within 72 Hours';
    heading = 'Your 3D print is ready';
    introduction = 'Your print is complete! You can collect it from the EV Studio/Lounge.';
    detailTitle = 'Pickup window';
    detailText = 'Please collect your print within 72 hours of this notification. If this window includes a weekend, you have 96 hours instead.';
    nextSteps = 'After the pickup window, unclaimed prints will be discarded to make space for new projects.';
  } else {
    subject = '3D Print Job Flagged, Action Required';
    heading = 'Your print request needs attention';
    introduction = 'Your 3D print request has been flagged. Please review the details below.';
    // Unknown reasons get a generic review message rather than unvalidated text.
    const flagReason = String(rowData[11] || '').trim(); // Column L
    const flaggedReasons = toolsSheet.getRange('C5:C').getValues().flat()
      .map(reason => String(reason).trim()).filter(Boolean);
    detailTitle = 'Flag reason';
    if (flaggedReasons.includes(flagReason)) {
      detailText = flagReason;
    } else {
      detailText = 'Your request requires review by a lab assistant.';
      console.warn(`Unlisted Flag Reason detected: "${flagReason}". This was not found in Automation_Tools C5:C.`);
    }

    // Authorization rejection has a separate contact; other flags refer to staff.
    const authorizationReason = String(toolsSheet.getRange('C18').getValue()).trim();
    nextSteps = authorizationReason && flagReason === authorizationReason
      ? `The email address on your submission is not on the current authorized-user roster. If you think this is an error, please reach out to ${contactEmail}.`
      : 'Please contact a lab assistant for more information. You are also welcome to visit the lab during operational hours to discuss your request in person.';
  }

  // Share the same content between formats to keep policy and instructions aligned.
  const body = [
    'Hello Sullivan Student,', introduction,
    `${detailTitle}:\n${detailText}`, nextSteps,
    'Best wishes,\nYour Lab Assistants',
  ].join('\n\n');
  const accent = completed ? '#166534' : '#9a3412';
  // Escape every dynamic value before placing it in HTML, including sheet text.
  // Insert only the fixed contact link after escaping the surrounding message.
  const nextStepsHtml = escapePrintEmailHtml_(nextSteps).replace(contactEmail,
    `<a href="mailto:${contactEmail}" style="color:#b91c1c;text-decoration:underline;">${contactEmail}</a>`);
  const htmlBody = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f3f4f6;color:#1f2937;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;">
      <tr><td style="padding:24px 28px;background-color:#b91c1c;border-radius:12px 12px 0 0;color:#ffffff;font-size:14px;font-weight:bold;letter-spacing:1px;">SULLIVAN PRINT QUEUE</td></tr>
      <tr><td style="padding:28px;font-size:16px;line-height:1.6;">
        <p style="margin:0 0 12px;color:${accent};font-size:13px;font-weight:bold;text-transform:uppercase;">${completed ? 'Ready for pickup' : 'Action required'}</p>
        <h1 style="margin:0 0 20px;font-size:26px;line-height:1.25;color:#111827;">${escapePrintEmailHtml_(heading)}</h1>
        <p style="margin:0 0 16px;">Hello Sullivan Student,</p>
        <p style="margin:0 0 24px;">${escapePrintEmailHtml_(introduction)}</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:18px;background-color:#f9fafb;border-left:4px solid ${accent};">
          <p style="margin:0 0 6px;font-weight:bold;">${escapePrintEmailHtml_(detailTitle)}</p>
          <p style="margin:0;">${escapePrintEmailHtml_(detailText)}</p>
        </td></tr></table>
        <p style="margin:24px 0;">${nextStepsHtml}</p>
        <p style="margin:0;">Best wishes,<br><strong>Your Lab Assistants</strong></p>
      </td></tr>
      <tr><td style="padding:16px 28px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:1.5;">Sullivan &bull; 3D Printing Notifications</td></tr>
    </table>
  </td></tr></table>
</body></html>`;

  return { subject, body, htmlBody };
}

/** Escapes HTML text characters; callers must not use it as a general URL sanitizer. */
function escapePrintEmailHtml_(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}
