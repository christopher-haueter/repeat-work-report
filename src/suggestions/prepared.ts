import type { FixKind } from './fixes.ts';

/**
 * Written in advance with Claude for the made-up log, then kept as plain text.
 * Nothing here is worked out while the page is open, and none of it affects the ranking.
 */
export type Suggestion = { kind: FixKind; text: string; askFirst: string };

/** Readable names for tasks the rules found. A task with no entry shows its rule-made name. */
export const PLAIN_NAMES: Record<string, string> = {
  'email-spreadsheet-invoice-total': 'Copying invoice totals from email to a spreadsheet',
  'order-system-crm-order-status': 'Retyping order status into the CRM',
  'crm-spreadsheet-document-report-status-week': 'Building the weekly status report',
  'order-system-email-delivery-order-question': 'Answering "where is my order" emails',
  'chat-approval-chase-purchase': 'Chasing purchase approvals in chat',
  'spreadsheet-chat-day-figure-sale': 'Adding up and posting daily sales figures',
  'meeting-check-morning': 'Holding the morning check-in',
};

export const SUGGESTIONS: Record<string, Suggestion> = {
  'email-spreadsheet-invoice-total': {
    kind: 'automation',
    text: 'A small script reads each invoice email, picks out the number and the total, and adds a row to the spreadsheet. A person checks the new rows once a day.',
    askFirst: 'Do most invoices arrive in the same few layouts?',
  },
  'order-system-crm-order-status': {
    kind: 'existing_tool',
    text: 'Check whether the order system can send its status to the CRM by itself. If it has that setting, turn it on and nobody retypes the status.',
    askFirst: 'Who reads the order status in the CRM, and how fresh must it be?',
  },
  'crm-spreadsheet-document-report-status-week': {
    kind: 'template',
    text: 'Five people build much the same report every Friday. Make one shared template with the export and the headings already in place, so each person only adds their own notes.',
    askFirst: 'Which parts of the report does anyone act on?',
  },
  'order-system-email-delivery-order-question': {
    kind: 'template',
    text: 'Write three saved replies: on its way, delayed, and lost. Each has a gap for the delivery date, so the agent looks up the order and fills in one thing.',
    askFirst: 'Would one message sent when an order ships stop most of these questions?',
  },
  'chat-approval-chase-purchase': {
    kind: 'existing_tool',
    text: 'Many purchasing and form tools have an approval step that sends its own reminders. Use the one you already pay for, so people stop asking in chat.',
    askFirst: 'Do approvals stall because nobody saw them, or because the budget is unclear?',
  },
  'spreadsheet-chat-day-figure-sale': {
    kind: 'stop',
    text: 'Two people post the daily figures. Ask who uses them. If nobody does, stop. If someone does, one person can post them once a week.',
    askFirst: 'What did anyone last change because of these figures?',
  },
};
