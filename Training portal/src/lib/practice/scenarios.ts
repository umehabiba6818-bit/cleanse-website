import 'server-only'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { PracticeCheck } from './draft-booking'

/**
 * Step-by-step practice tasks (public/practice/task.html): made-up clients, chats, calls and Discord.
 * Every rule comes from the module summaries. The answers stay here: the page only gets the steps,
 * with options in a random order and ids that don't give the answer away.
 */

type Msg = { from: 'in' | 'out' | 'sys'; t: string }
export type Scene =
  | { type: 'sms'; name: string; sub: string; msgs: Msg[] }
  | { type: 'call'; name: string; sub: string; says: string }
  | { type: 'note'; title: string; lines: string[] }

type Field = { k: string; label: string; ph?: string; pre?: string; suf?: string; num?: boolean; ok: (v: string) => boolean }
type Base = { id: string; title: string; why: string; prompt: string; scene?: Scene }
type StepDef = Base &
  (
    | { kind: 'choice'; options: string[]; answer: number; reply?: boolean }
    | { kind: 'multi'; options: string[]; answer: number[] }
    | { kind: 'order'; items: string[] }
    | { kind: 'fields'; fields: Field[] }
    | { kind: 'channel'; answer: string; message?: { label: string; ph: string; ok: (v: string) => boolean } }
  )
type TaskDef = { lead: string; intro?: Scene; steps: StepDef[] }

/** Discord channels, as Module 3 and Module 5 name them. */
const CHANNELS = ['shift-in-and-out', 'sales-team-daily-communications', 'sales-shift-handoff', 'sales-guidelines', 'training-videos', 'text-templates']

const low = (v: string) => v.toLowerCase()
const num = (v: string) => Number(v.replace(/[$,\s]/g, ''))
const near = (v: string, want: number) => Number.isFinite(num(v)) && v.trim() !== '' && Math.abs(num(v) - want) < 0.011

const sms = (name: string, phone: string, msgs: Msg[]): Scene => ({ type: 'sms', name, sub: `RingCentral · ${phone}`, msgs })
const said = (t: string): Msg => ({ from: 'in', t })

const SERVICES = ['Regular clean', 'Deep clean', 'Move-in or move-out clean', 'Post-construction clean', 'Commercial clean', 'Airbnb clean']
const svc = (id: string, name: string, phone: string, text: string, right: string, why: string, also: string[]): StepDef => ({
  id,
  kind: 'choice',
  title: `Service for ${name.split(' ')[0]}`,
  prompt: `Which service fits ${name.split(' ')[0]}?`,
  scene: sms(name, phone, [said(text)]),
  options: [right, ...also],
  answer: 0,
  why,
})

const TASKS: Record<string, TaskDef> = {
  /* ---------------- Module 1: Welcome to Cleanse Co ---------------- */
  'service-match': {
    lead: 'New clients are texting the business line. For each one, pick the right service or the right reply, the way Module 1 explained our services and how we talk to clients.',
    steps: [
      svc('moveout', 'Olivia Chen', '(647) 555-0142', 'Hi! We’re moving out of our apartment next Friday and it will be empty by then. Can you also clean inside the fridge and the oven?', 'Move-in or move-out clean', 'An empty home that needs the inside of cabinets, drawers, the fridge and the oven is a move-in or move-out clean.', ['Regular clean', 'Airbnb clean', 'Commercial clean']),
      svc('regular', 'Ahmed Karim', '(416) 555-0175', 'Looking for someone to keep our house tidy every two weeks. Just dusting, floors, the kitchen counters and a light bathroom clean.', 'Regular clean', 'A home that only needs maintenance (dusting, vacuuming, mopping, kitchen surfaces, a light bathroom clean) gets a regular clean.', ['Deep clean', 'Post-construction clean', 'Move-in or move-out clean']),
      svc('reno', 'Rachel Moore', '(905) 555-0119', 'Our kitchen renovation just finished. There is dust and debris everywhere, even on the windows and the fixtures.', 'Post-construction clean', 'Dust and debris after building work, on surfaces, windows, floors and fixtures, is a post-construction clean.', ['Regular clean', 'Airbnb clean', 'Deep clean']),
      svc('airbnb', 'Daniel Brooks', '(647) 555-0133', 'I host my condo on Airbnb. I need it reset between guests: beds made, fresh towels and the basics restocked.', 'Airbnb clean', 'A full reset between guests, with bed making, towels and restocking, is an Airbnb clean.', ['Regular clean', 'Commercial clean', 'Move-in or move-out clean']),
      svc('deep', 'Sofia Romano', '(416) 555-0158', 'We haven’t cleaned properly in months. The baseboards are dirty, there’s grease in the kitchen and soap scum in the shower.', 'Deep clean', 'Baseboards, detailed scrubbing, and grease and soap scum removal: that’s a deep clean.', ['Regular clean', 'Move-in or move-out clean', 'Airbnb clean']),
      svc('office', 'Kevin Walsh', '(905) 555-0186', 'Do you clean offices? We need the desk areas, floors, washrooms and garbage done for a team of 12.', 'Commercial clean', 'Desk areas, floors, washrooms, garbage and common areas: that’s a commercial clean.', ['Regular clean', 'Post-construction clean', 'Deep clean']),
      {
        id: 'carpet',
        kind: 'choice',
        reply: true,
        title: 'Carpet stain question',
        prompt: 'What do you reply to Nadia?',
        scene: sms('Nadia Hussain', '(647) 555-0164', [said('There’s a red wine stain on my living room carpet. Can you guarantee it will come out?')]),
        options: [
          'Our carpet shampoo is a machine deep clean that treats stains and odors. We’ll do our best, but we can’t guarantee the stain will come out completely.',
          'Yes, we guarantee it will come out 100%.',
          'If the stain doesn’t come out, the cleaning is free.',
          'Sorry, we don’t clean carpets.',
        ],
        answer: 0,
        why: 'Carpet shampoo is a machine deep clean with stain and odor removal, but we never guarantee the result.',
      },
      {
        id: 'area',
        kind: 'choice',
        reply: true,
        title: 'Do we serve Oshawa?',
        prompt: 'What do you reply to Tom?',
        scene: sms('Tom Bennett', '(905) 555-0141', [said('Hi, do you come out to Oshawa? That’s where I live.')]),
        options: [
          'Yes, we serve the whole GTA, including Oshawa. What kind of cleaning do you need?',
          'Sorry, we only clean in Toronto.',
          'Only if you book a deep clean.',
          'You’ll have to ask the cleaner if she wants to drive there.',
        ],
        answer: 0,
        why: 'We serve the whole GTA, 22 communities, east to Pickering, Ajax, Whitby and Oshawa.',
      },
      {
        id: 'contact',
        kind: 'choice',
        reply: true,
        title: 'Client asks for the cleaner’s number',
        prompt: 'What do you reply to Olivia?',
        scene: sms('Olivia Chen', '(647) 555-0142', [said('Can I have the cleaner’s number? I want to tell her where the keys are.')]),
        options: [
          'You can tell us, and we’ll pass it on to the cleaner. Our team is here for anything you need.',
          'Sure, I’ll send you her number now.',
          'I’ll give her your number so she can call you.',
          'Just leave a note on the door for her.',
        ],
        answer: 0,
        why: 'Clients always talk to our team, never directly to a cleaner. Listen, and tell them what happens next.',
      },
    ],
  },

  /* ---------------- Module 2: The sales rep role ---------------- */
  'shift-plan': {
    lead: 'It’s your shift. Put each part of the job in the right order and answer what comes up, the way Module 2 explained the sales rep role.',
    steps: [
      {
        id: 'start',
        kind: 'order',
        title: 'Start of your shift',
        prompt: 'Your shift is starting. Put these in the right order.',
        items: ['Write “Signed in” in the shift in and out channel on Discord', 'Read the sales shift handoff from top to bottom', 'Finish the pending tasks'],
        why: 'First write “Signed in” on Discord, then read the whole handoff (you can’t start before that), then finish the pending tasks first.',
      },
      {
        id: 'morning',
        kind: 'choice',
        title: 'Morning shift hours',
        prompt: 'You’re on the morning shift. What are your hours in Toronto time?',
        options: ['8 AM to 3 PM', '9 AM to 5 PM', '3 PM to 11 PM', '7 AM to 2 PM'],
        answer: 0,
        why: 'Toronto time: the morning shift is 8 AM to 3 PM, the evening shift 3 PM to 11 PM.',
      },
      {
        id: 'winter',
        kind: 'choice',
        title: 'Evening shift in winter, Pakistan time',
        prompt: 'It’s January (winter) and you work the evening shift. What are your hours in Pakistan time?',
        options: ['1 AM to 9 AM', '12 AM to 8 AM', '6 PM to 1 AM', '5 PM to 12 AM'],
        answer: 0,
        why: 'In Pakistan, winter: 6 PM to 1 AM (morning shift) and 1 AM to 9 AM (evening shift). In summer: 5 PM to 12 AM and 12 AM to 8 AM.',
      },
      {
        id: 'door',
        kind: 'choice',
        title: 'Nobody answers the door',
        prompt: 'What do you do?',
        scene: { type: 'note', title: 'Message from the cleaner', lines: ['“I’m at the door for the 10 AM job. I knocked twice and nobody is answering.”'] },
        options: ['Call the client yourself, then update the cleaner', 'Send the cleaner the client’s number so they can call', 'Tell the cleaner to leave and cancel the job', 'Wait and check again at the end of your shift'],
        answer: 0,
        why: 'Help the cleaner get in. If nobody answers the door, you call the client. Cleaners and clients never contact each other directly.',
      },
      {
        id: 'photos',
        kind: 'choice',
        title: 'Checking the after photos',
        prompt: 'What do you do?',
        scene: { type: 'note', title: 'Deep clean · before and after photos', lines: ['The job is still in progress.', 'In the after photo of the stove, there is still grease on the top.'] },
        options: ['Mark the issue on that photo in the app', 'Nothing, the cleaner knows what to do', 'Text the client to ask if the stove is okay', 'Give the client a discount right away'],
        answer: 0,
        why: 'For move-in, move-out and deep cleans, check the before and after photos. If a spot isn’t clean, mark the issue in the app.',
      },
      {
        id: 'booking',
        kind: 'order',
        title: 'How a booking works',
        prompt: 'Put the steps of a booking in the right order.',
        items: ['The client calls or texts', 'Collect the details and give an estimate', 'Create the booking and send the details', 'Find a cleaner who is available', 'Ask for the $30 deposit', 'Assign the cleaner and confirm the booking', 'After the job, ask for the remaining payment'],
        why: 'Call or text, details and estimate, create the booking and send the details, find a cleaner, $30 deposit, assign and confirm, then the remaining payment after the job.',
      },
      {
        id: 'deposit',
        kind: 'choice',
        title: 'The deposit',
        prompt: 'A new client is ready to book. How much deposit do you ask for?',
        options: ['$30', '$20', '$50', 'No deposit, they pay after the job'],
        answer: 0,
        why: 'Every new booking needs a $30 deposit.',
      },
      {
        id: 'handoff',
        kind: 'multi',
        title: 'What goes in the handoff',
        prompt: 'Your shift is ending. Which of these go in your handoff? Pick all that apply.',
        options: ['Pending payments', 'Cleaner availability', 'Jobs for tomorrow', 'Jobs in process', 'Calls, texts and bookings', 'Pending tasks', 'Clients’ full card details', 'Your break times'],
        answer: [0, 1, 2, 3, 4, 5],
        why: 'The handoff has: pending payments, cleaner availability, jobs for tomorrow, jobs in process, calls, texts and bookings, and pending tasks.',
      },
      {
        id: 'meeting',
        kind: 'choice',
        title: 'End of shift meeting',
        prompt: 'What happens at the end of every shift?',
        options: ['A 15 minute team meeting on Discord, where you explain what happened', 'A 1 hour training video', 'Nothing, you just log off', 'A written test'],
        answer: 0,
        why: 'At the end of your shift, join the 15 minute team meeting on Discord and explain what happened. Then write the handoff.',
      },
      {
        id: 'deadline',
        kind: 'choice',
        title: 'Morning shift handoff time',
        prompt: 'You’re on the morning shift. When must your handoff be sent?',
        options: ['By 12:15 AM Pakistan time at the latest', 'By 3 AM Pakistan time', 'Before the next morning shift starts', 'Whenever you have time'],
        answer: 0,
        why: 'Morning shift: send the handoff by 12:15 AM Pakistan time at the latest.',
      },
    ],
  },

  /* ---------------- Module 3: Tools we use ---------------- */
  'team-tools': {
    lead: 'Use the right tool and the right Discord channel for each situation, the way Module 3 showed you. In Discord, tap a channel to open it.',
    steps: [
      {
        id: 'signin',
        kind: 'channel',
        title: 'Sign in for your shift',
        prompt: 'Your shift is starting. Where do you mark your attendance? Open the channel and write the message.',
        answer: 'shift-in-and-out',
        message: { label: 'Your message', ph: 'Message', ok: (v) => /signed\s*in/i.test(v) },
        why: 'Write “Signed in” in the shift in and out channel when you start. This is your attendance.',
      },
      {
        id: 'read',
        kind: 'channel',
        title: 'Find out what happened last shift',
        prompt: 'Before you do anything else, where do you read everything that happened on the last shift?',
        answer: 'sales-shift-handoff',
        why: 'The sales shift handoff is the most important channel. It tells the next person everything that happened.',
      },
      {
        id: 'deposit',
        kind: 'channel',
        title: 'Ask the team about a deposit',
        prompt: 'You need to check with the team that Priya’s deposit came in. Open the right channel and write your question.',
        scene: sms('Priya Nair', '(416) 555-0110', [said('Hi! I just sent the $30 deposit for Saturday’s cleaning.')]),
        answer: 'sales-team-daily-communications',
        message: { label: 'Your question', ph: 'Message', ok: (v) => /priya/i.test(v) && /nair/i.test(v) && /deposit/i.test(v) },
        why: 'Questions about clients and deposits go in sales team daily communications. Ask about the deposit, with the client’s full name.',
      },
      {
        id: 'rules',
        kind: 'channel',
        title: 'Look up a rule',
        prompt: 'You forgot a rule from one of the modules. Where is the summary of all the modules?',
        answer: 'sales-guidelines',
        why: 'Sales guidelines has the summary of all the modules.',
      },
      {
        id: 'videos',
        kind: 'channel',
        title: 'Watch more videos',
        prompt: 'You want to watch more training videos. Where do you find them?',
        answer: 'training-videos',
        why: 'The training videos channel has more videos you can watch anytime.',
      },
      {
        id: 'calls',
        kind: 'choice',
        title: 'Where calls come in',
        prompt: 'A client calls the business number. Where does the call come in?',
        options: ['RingCentral', 'Discord', 'The Cleanse Co app', 'Your personal phone'],
        answer: 0,
        why: 'Every client call and text comes in on RingCentral.',
      },
      {
        id: 'app',
        kind: 'choice',
        title: 'Where bookings are made',
        prompt: 'Where do you create bookings and see clients and cleaners?',
        options: ['The Cleanse Co app', 'RingCentral', 'Discord', 'A spreadsheet'],
        answer: 0,
        why: 'The Cleanse Co app is for bookings, clients and cleaners.',
      },
      {
        id: 'order',
        kind: 'order',
        title: 'Handoff order',
        prompt: 'Put the parts of the handoff in the right order.',
        items: ['Pending payments', 'Cleaner availability', 'Jobs for tomorrow', 'Jobs in process', 'Calls, texts and bookings', 'Pending tasks'],
        why: 'Handoff order: pending payments, cleaner availability, jobs for tomorrow, jobs in process, calls, texts and bookings, pending tasks.',
      },
      {
        id: 'mine',
        kind: 'choice',
        title: 'Whose job it is',
        prompt: 'During your shift a text came in and nobody replied. Whose job was it?',
        options: ['Mine. Every call, text and booking during my shift is my responsibility.', 'The next shift’s', 'The cleaner’s', 'Nobody’s, it was a busy shift'],
        answer: 0,
        why: 'Whatever happens during your shift is your responsibility: every call, every text and every booking.',
      },
    ],
  },

  /* ---------------- Module 5: RingCentral ---------------- */
  'ringcentral-texts': {
    lead: 'You just finished a call with a new client, Hannah. Send her the confirmation text. Then, after the job, work out what she pays, the way the Module 5 videos showed you.',
    intro: {
      type: 'note',
      title: 'Your notes from the call',
      lines: ['Hannah Lewis, (647) 555-0168', 'Apartment, 2 bedrooms and 1 bathroom', 'Regular clean', 'Saturday at 10 AM', 'You estimated 3 hours for 1 cleaner', 'Price: $40 + tax per hour, per cleaner'],
    },
    steps: [
      {
        id: 'template',
        kind: 'choice',
        title: 'Pick the confirmation template',
        prompt: 'Which template do you copy from the text templates channel on Discord?',
        options: ['Booking confirmation, number 12', 'Payment due, number 21', 'Booking confirmation, number 21', 'No template, I write my own text'],
        answer: 0,
        why: 'Copy the booking confirmation template, number 12, from the text templates channel, and paste it in the client’s chat.',
      },
      {
        id: 'fill',
        kind: 'fields',
        title: 'Fill in the confirmation text',
        prompt: 'Fill in the details of Hannah’s confirmation text from your call notes.',
        fields: [
          { k: 'size', label: 'Property size', ph: 'e.g. 1 bedroom, 1 bathroom apartment', ok: (v) => /\b2\b|two/i.test(v) && /bed/i.test(v) && /\b1\b|one/i.test(v) && /bath/i.test(v) },
          { k: 'date', label: 'Date', ph: 'Day', ok: (v) => /sat/i.test(v) },
          { k: 'time', label: 'Time', ph: 'Start time', ok: (v) => /\b10\b/.test(v) },
          { k: 'hours', label: 'Estimated hours', num: true, suf: 'hours', ok: (v) => near(v, 3) },
          { k: 'cleaners', label: 'Number of cleaners', num: true, ok: (v) => near(v, 1) },
          { k: 'price', label: 'Price', ph: 'How you write the hourly price', ok: (v) => /\b40\b/.test(v) && /tax/i.test(v) && /per\s+cleaner/i.test(v) },
          { k: 'type', label: 'Type of cleaning', ok: (v) => /regular/i.test(v) },
        ],
        why: 'Use the details from your call notes. Write the price as “$40 + tax per hour, per cleaner”: always “per cleaner” next to the hourly price.',
      },
      {
        id: 'confirmed',
        kind: 'choice',
        reply: true,
        title: 'Is the booking confirmed?',
        prompt: 'Hannah hasn’t sent her address or the deposit yet. What do you reply?',
        scene: sms('Hannah Lewis', '(647) 555-0168', [{ from: 'out', t: 'Hi Hannah, thank you for choosing Cleanse Clean! Here are the details of your booking: …' }, said('Perfect, see you Saturday!')]),
        options: [
          'Great! To confirm the booking, please reply with your full name and address, and send the $30 deposit.',
          'You’re all booked, see you Saturday!',
          'You’re booked. You can pay the deposit after the cleaning.',
          'Please send the full payment now to confirm.',
        ],
        answer: 0,
        why: 'Wait for the client’s name, address and $30 deposit. Without the deposit, we don’t confirm the booking.',
      },
      {
        id: 'hours',
        kind: 'fields',
        title: 'Hours worked',
        prompt: 'The job is done. How many hours did the cleaner work?',
        scene: { type: 'note', title: 'After the job', lines: ['The cleaner started at 10:00 AM and finished at 1:30 PM.', 'Admin note: Ana, 1 cleaner, 3 hours estimated, $38 per hour, $30 deposit received.'] },
        fields: [{ k: 'h', label: 'Hours worked', num: true, suf: 'hours', ph: 'e.g. 2.5', ok: (v) => near(v, 3.5) }],
        why: 'Check the start and finish time with the cleaner: 10:00 AM to 1:30 PM is 3.5 hours.',
      },
      {
        id: 'amount',
        kind: 'fields',
        title: 'Amount due',
        prompt: 'Work out what Hannah pays now: hours × rate, plus 13% tax, minus the deposit. Read the rate in the admin note.',
        scene: { type: 'note', title: 'After the job', lines: ['The cleaner started at 10:00 AM and finished at 1:30 PM.', 'Admin note: Ana, 1 cleaner, 3 hours estimated, $38 per hour, $30 deposit received.'] },
        fields: [{ k: 'a', label: 'Amount due', num: true, pre: '$', ph: '0.00', ok: (v) => near(v, 120.29) }],
        why: 'Read the admin note for the rate: 3.5 hours × $38 = $133. With 13% tax it is $150.29. Minus the $30 deposit, Hannah pays $120.29.',
      },
      {
        id: 'paytemplate',
        kind: 'choice',
        title: 'Pick the payment template',
        prompt: 'Which text do you send Hannah for the payment?',
        options: ['Payment due, number 21, with the amount and the hours changed', 'Payment due, number 21, exactly as it is', 'Booking confirmation, number 12', 'No template, only the amount'],
        answer: 0,
        why: 'Copy the payment due template (number 21), change the amount and the hours, and send it.',
      },
      {
        id: 'received',
        kind: 'choice',
        title: 'When the payment comes in',
        prompt: 'Hannah texts “Sent!”. What do you do?',
        options: ['Check that the payment is really received, then add an admin note and fill in the finances', 'Mark it as paid right away', 'Nothing, the job is finished', 'Ask the cleaner to check the payment'],
        answer: 0,
        why: 'When the payment is really received, add an admin note and fill in the finances.',
      },
    ],
  },

  /* ---------------- Module 6: Handling complaints ---------------- */
  'complaint-chat': {
    lead: 'A client is unhappy after her deep clean. Reply to her and handle the complaint, then answer a few more, the way Module 6 showed you.',
    steps: [
      {
        id: 'first',
        kind: 'choice',
        reply: true,
        title: 'Your first reply',
        prompt: 'What do you reply to Laura first?',
        scene: sms('Laura Bennett', '(416) 555-0193', [said('Hi, the cleaner left an hour ago and the bathroom isn’t clean. There’s still soap scum all over the shower. I’m really disappointed.')]),
        options: [
          'I’m so sorry about this. Thank you for telling us. Could you send me some pictures? Let me look into it, and I’ll get back to you.',
          'Please calm down. Our cleaners are always very careful.',
          'That’s not our fault. The shower was very dirty.',
          'I’ll give the cleaner your number so you can sort it out together.',
        ],
        answer: 0,
        why: 'Apologize, thank them, always ask for pictures, and tell them what happens next. Never tell them to calm down, never say it’s not our fault, and clients never talk to the cleaner directly.',
      },
      {
        id: 'check',
        kind: 'multi',
        title: 'Look into it',
        prompt: 'Laura sent the pictures. What do you do now? Pick all that apply.',
        scene: sms('Laura Bennett', '(416) 555-0193', [said('Hi, the cleaner left an hour ago and the bathroom isn’t clean. There’s still soap scum all over the shower. I’m really disappointed.'), { from: 'out', t: 'I’m so sorry about this. Thank you for telling us. Could you send me some pictures? Let me look into it, and I’ll get back to you.' }, said('📷 3 photos'), said('Here they are.')]),
        options: ['Check the cleaner instructions in the booking', 'Check the admin notes', 'Check the before and after photos', 'Ask the cleaner politely what happened', 'Offer Laura a full refund straight away', 'Tell Laura the cleaner made the mistake'],
        answer: [0, 1, 2, 3],
        why: 'Open the booking: check the cleaner instructions, the admin notes and the before and after photos. Ask the cleaner too, politely, and hear both sides. Never blame the cleaner, and never offer a refund without the team.',
      },
      {
        id: 'refund',
        kind: 'choice',
        reply: true,
        title: 'She asks for a refund',
        prompt: 'What do you reply?',
        scene: sms('Laura Bennett', '(416) 555-0193', [said('Honestly, I want a full refund.')]),
        options: ['I understand. Let me discuss this with the team, and I’ll get back to you shortly.', 'Sure, I’ll refund you in full now.', 'Sorry, we don’t give refunds.', 'I can refund half. That’s fair, right?'],
        answer: 0,
        why: 'Refunds: always discuss it with the team first. Don’t say yes, and don’t say no.',
      },
      {
        id: 'who',
        kind: 'choice',
        title: 'Who decides the discount',
        prompt: 'You share Laura’s pictures with the team on Discord. Who decides how much discount we offer?',
        options: ['The team. I never decide the amount myself.', 'I decide, up to 20%', 'The cleaner', 'Laura'],
        answer: 0,
        why: 'Share the pictures with the team on Discord and ask how much discount we can offer. Never decide the amount by yourself.',
      },
      {
        id: 'offer',
        kind: 'choice',
        reply: true,
        title: 'Offer what the team decided',
        prompt: 'What do you text Laura?',
        scene: { type: 'note', title: 'The team on Discord', lines: ['“Offer her 20% off her next cleaning.”'] },
        options: [
          'I’m really sorry again, Laura. Our team would like to offer you 20% off your next cleaning.',
          'Our team can offer 20% off your next cleaning, and I’ll also send a cleaner back today for free.',
          'Our team can offer 30% off, since you were so upset.',
          'The team said no, sorry.',
        ],
        answer: 0,
        why: 'Go back to the client, apologize again, and offer exactly what the team decided. Ask the team before you promise a re-clean.',
      },
      {
        id: 'close',
        kind: 'multi',
        title: 'Close the complaint',
        prompt: 'Laura accepts the offer. What do you do now? Pick all that apply.',
        options: ['Write in the admin notes what happened and what we offered', 'Send one more text later to ask if everything is okay now', 'Delete the conversation', 'Give Laura the cleaner’s number for next time'],
        answer: [0, 1],
        why: 'Write in the admin notes what happened and what we offered. Once it’s solved, send one more text to ask if everything is okay now.',
      },
      {
        id: 'broken',
        kind: 'choice',
        title: 'Something broken',
        prompt: 'What do you do?',
        scene: sms('Ryan Patel', '(905) 555-0152', [said('Your cleaner broke a lamp in my living room!')]),
        options: ['Apologize, ask for pictures, and tell the team right away. Don’t promise to pay for it.', 'Promise Ryan we’ll pay for a new lamp', 'Say the lamp was probably broken already', 'Ask the cleaner to call Ryan and sort it out'],
        answer: 0,
        why: 'Something broken or missing: ask for pictures and tell the team right away. Don’t promise to pay for anything.',
      },
      {
        id: 'noshow',
        kind: 'multi',
        title: 'The cleaner didn’t show up',
        prompt: 'What do you do? Pick all that apply.',
        scene: sms('Grace Kim', '(647) 555-0177', [said('It’s 11 and nobody has come. Where is the cleaner?')]),
        options: ['Find a replacement cleaner', 'Inform the cleaner manager', 'Apologize to Grace', 'Tell Grace to book another day herself', 'Give Grace the cleaner’s number'],
        answer: [0, 1, 2],
        why: 'Cleaner didn’t show up: find a replacement cleaner, inform the cleaner manager, and apologize to the client.',
      },
      {
        id: 'rude',
        kind: 'choice',
        title: 'A complaint about the cleaner',
        prompt: 'You apologize and talk to the cleaner. Who else must you always tell?',
        scene: sms('Emily Clark', '(416) 555-0124', [said('The cleaner was on her phone the whole time and was rude to me.')]),
        options: ['The cleaner manager', 'No one else', 'Only the next sales rep, in the handoff', 'The other clients'],
        answer: 0,
        why: 'Always tell the cleaner manager. They need to know about every complaint about a cleaner.',
      },
    ],
  },

  /* ---------------- Module 7: Important details ---------------- */
  'price-situations': {
    lead: 'Clients are asking about prices and bookings. Answer each one the way Module 7 explained our rules.',
    steps: [
      {
        id: 'toomuch',
        kind: 'choice',
        reply: true,
        title: 'Price is too high',
        prompt: 'What do you reply to Joseph?',
        scene: sms('Joseph Park', '(647) 555-0115', [said('$40 an hour is really out of my budget. Can you do any better?')]),
        options: ['I can do $38 an hour plus tax.', 'Okay, $35 an hour plus tax.', 'Fine, $30 an hour.', 'I can do $38 an hour, tax included.'],
        answer: 0,
        why: 'If it’s really out of budget, go down step by step: $38, $37, $36, $35. Never go straight to the minimum, and always add 13% tax.',
      },
      {
        id: 'below',
        kind: 'choice',
        reply: true,
        title: 'Client wants less than $35',
        prompt: 'You already went down to $35. What do you reply?',
        scene: sms('Joseph Park', '(647) 555-0115', [{ from: 'sys', t: 'You offered $38, $37, $36, and then $35.' }, said('Can you do $32 an hour?')]),
        options: ['I’m sorry, $35 an hour plus tax is the lowest we can go.', 'Okay, $32 is fine.', 'Let’s meet in the middle at $33.', 'Okay, $32, but you pay the tax.'],
        answer: 0,
        why: 'Never go below $35. If the client can’t accept that, we can’t take the job.',
      },
      {
        id: 'think',
        kind: 'choice',
        reply: true,
        title: '“Let me think about it”',
        prompt: 'What do you reply to Sara?',
        scene: sms('Sara Lopez', '(416) 555-0136', [said('Hmm, let me think about it.')]),
        options: ['Of course! If it helps, I can offer you 10% off.', 'Okay, bye.', 'I can give you 50% off if you book now.', 'The price goes up if you wait.'],
        answer: 0,
        why: 'A 10% discount is only for a low budget, or when the client says “let me think about it”.',
      },
      {
        id: 'short',
        kind: 'choice',
        title: 'A short job',
        prompt: 'How do you price Paul’s job?',
        scene: sms('Paul Novak', '(905) 555-0161', [said('I just need a quick clean of my kitchen and bathroom before guests arrive. Maybe an hour and a half.')]),
        options: ['A flat price, $110 to $120 plus tax', '1.5 hours × $40, plus tax', '1.5 hours × $35, plus tax', 'No charge, it’s a short job'],
        answer: 0,
        why: 'A job of only 1 to 2 hours gets a flat price: $110 to $120 plus tax.',
      },
      {
        id: 'twohours',
        kind: 'choice',
        reply: true,
        title: 'A lot to clean in 2 hours',
        prompt: 'What do you reply to Megan?',
        scene: sms('Megan Ross', '(647) 555-0129', [said('It’s a 4 bedroom house and it’s pretty messy, but I only want to pay for 2 hours.')]),
        options: [
          'For a home this size, we need 3 hours minimum. If you’d like to keep it to 2 hours, it’s $120 plus tax, and we can’t guarantee the results.',
          'Sure, 2 hours at $40 an hour.',
          'No problem, we’ll get it all done in 2 hours.',
          'Sorry, we can’t help you.',
        ],
        answer: 0,
        why: 'A lot to clean but only 2 hours: say 3 hours minimum. If they don’t agree, $120 plus tax, and the results aren’t guaranteed.',
      },
      {
        id: 'total',
        kind: 'fields',
        title: 'Work out a price',
        prompt: 'What does this job cost in total, with tax?',
        scene: { type: 'note', title: 'The booking', lines: ['Regular clean, 1 cleaner', '3 hours at $40 an hour'] },
        fields: [{ k: 't', label: 'Total with tax', num: true, pre: '$', ph: '0.00', ok: (v) => near(v, 135.6) }],
        why: '3 hours × $40 = $120. Always add 13% tax: $120 + $15.60 = $135.60.',
      },
      {
        id: 'trip',
        kind: 'choice',
        reply: true,
        title: 'Trip cost',
        prompt: 'What do you reply to Chris?',
        scene: sms('Chris Young', '(905) 555-0148', [said('I’m about 30 km away from you. Is there an extra charge for travel?')]),
        options: ['No, there’s no trip cost within 50 km.', 'Yes, there’s a $20 trip cost.', 'Yes, $1 for every km.', 'Only if it’s a weekend.'],
        answer: 0,
        why: 'There is no trip cost within 50 km.',
      },
      {
        id: 'reno',
        kind: 'choice',
        reply: true,
        title: 'After a renovation',
        prompt: 'What do you reply to Nina before you quote?',
        scene: sms('Nina Ivanova', '(416) 555-0182', [said('We just renovated our basement. How much would a cleaning be?')]),
        options: ['Could you send me some pictures first, so I can give you an accurate quote?', 'It’s $40 an hour for 2 hours.', 'It’s a flat $110.', 'We don’t clean after renovations.'],
        answer: 0,
        why: 'For a post-renovation home, always ask for pictures before you quote.',
      },
      {
        id: 'talk',
        kind: 'choice',
        title: 'Talking about the cleaner',
        prompt: 'A client asks about the cleaner who is coming. Which of these is okay to talk about, if the client asks?',
        options: ['The cleaner’s gender', 'The cleaner’s religion', 'The cleaner’s race', 'All of them'],
        answer: 0,
        why: 'Never mention a cleaner’s race or religion. If they ask about gender, that’s okay.',
      },
      {
        id: 'cancel',
        kind: 'choice',
        title: 'Last minute cancellation',
        prompt: 'What happens with Mike’s $30 deposit?',
        scene: sms('Mike Turner', '(647) 555-0171', [said('Sorry, I need to cancel. The cleaner is coming in an hour.')]),
        options: ['We keep the deposit. To book again, he pays a new one.', 'We refund it.', 'We keep it for his next booking.', 'We charge him the full price.'],
        answer: 0,
        why: 'Last minute cancellation or no-show: we keep the $30 deposit. To book again, they pay a new one.',
      },
      {
        id: 'sir',
        kind: 'choice',
        reply: true,
        title: 'How you talk to clients',
        prompt: 'Which reply follows our rules?',
        scene: sms('Mike Turner', '(647) 555-0171', [said('Okay, understood. Thanks for your help.')]),
        options: ['You’re welcome, Mike! Text us anytime you want to book again.', 'You’re welcome, sir.', 'No problem, ma’am.', 'Okay.'],
        answer: 0,
        why: 'Never say “sir” or “ma’am”. Be warm and clear, and reply to every message.',
      },
    ],
  },

  /* ---------------- Module 8: Scripts and templates ---------------- */
  'practice-call': {
    lead: 'A new client is calling the business line. At each point of the call, pick what you say, the way Module 8 showed you. Then put the steps after the call in order.',
    steps: [
      {
        id: 'hello',
        kind: 'choice',
        reply: true,
        title: 'Answer the call',
        prompt: 'You pick up. What do you say?',
        scene: { type: 'call', name: 'Emma Wilson', sub: 'Incoming call · (905) 555-0127', says: '' },
        options: ['Hi, this is {me} from Cleanse Clean. How can I help you?', 'Hello? Who is this?', 'Cleanse Clean, what do you need?', 'Hi, this is {me}. Are you calling about a cleaning?'],
        answer: 0,
        why: 'Start every call with: “Hi, this is (your name) from Cleanse Clean. How can I help you?”',
      },
      {
        id: 'city',
        kind: 'choice',
        reply: true,
        title: 'First question',
        prompt: 'What do you ask first?',
        scene: { type: 'call', name: 'Emma Wilson', sub: 'On call · (905) 555-0127', says: 'Hi! I’m looking for a cleaning for my place.' },
        options: ['What city are you located in?', 'How many bedrooms and bathrooms are there?', 'Our price is $40 an hour.', 'What day works for you?'],
        answer: 0,
        why: 'After the intro, ask: “What city are you located in?”',
      },
      {
        id: 'type',
        kind: 'choice',
        reply: true,
        title: 'Second question',
        prompt: 'What do you ask next?',
        scene: { type: 'call', name: 'Emma Wilson', sub: 'On call · (905) 555-0127', says: 'I’m in Vaughan.' },
        options: ['Is it for a house or an apartment?', 'Do you need the appliances cleaned inside?', 'We require a $30 deposit.', 'What’s your full address?'],
        answer: 0,
        why: 'After the city, ask: “Is it for a house or an apartment?”',
      },
      {
        id: 'rooms',
        kind: 'choice',
        reply: true,
        title: 'Third question',
        prompt: 'What do you ask next?',
        scene: { type: 'call', name: 'Emma Wilson', sub: 'On call · (905) 555-0127', says: 'It’s an apartment.' },
        options: ['How many bedrooms and bathrooms are there?', 'Our hourly price is $40 + tax.', 'Do you have parking?', 'Can you send pictures?'],
        answer: 0,
        why: 'Then ask: “How many bedrooms and bathrooms are there?”',
      },
      {
        id: 'use',
        kind: 'choice',
        reply: true,
        title: 'Fourth question',
        prompt: 'What do you ask next?',
        scene: { type: 'call', name: 'Emma Wilson', sub: 'On call · (905) 555-0127', says: 'Two bedrooms and one bathroom.' },
        options: ['Is this a move-in or move-out clean, or is the home in regular use?', 'What day and time works for you?', 'We estimate 3 hours.', 'Do you have pets?'],
        answer: 0,
        why: 'Then ask: “Is this a move-in or move-out clean, or is the home in regular use?”',
      },
      {
        id: 'appl',
        kind: 'choice',
        reply: true,
        title: 'Fifth question',
        prompt: 'She said regular use. What do you ask next?',
        scene: { type: 'call', name: 'Emma Wilson', sub: 'On call · (905) 555-0127', says: 'We live here, so it’s in regular use.' },
        options: ['Do you need the kitchen appliances cleaned from the interior as well, or just the exterior?', 'What city are you located in?', 'Our price is $40 + tax per hour, per cleaner.', 'Is it a house or an apartment?'],
        answer: 0,
        why: 'If they say regular use, ask: “Do you need the kitchen appliances cleaned from the interior as well, or just the exterior?”',
      },
      {
        id: 'price',
        kind: 'choice',
        reply: true,
        title: 'Give the price',
        prompt: 'You estimate 3 hours for 1 cleaner. What do you say?',
        scene: { type: 'call', name: 'Emma Wilson', sub: 'On call · (905) 555-0127', says: 'Just the outside is fine.' },
        options: [
          'Our hourly price is $40 + tax per hour, per cleaner, and we estimate 3 hours for 1 cleaner. What day and time works for you?',
          'It’s $40 an hour for the whole team. When do you want us?',
          'It’s $35 an hour plus tax, for about 3 hours.',
          'It’s $120 in total, tax included. What day works?',
        ],
        answer: 0,
        why: 'Say: “Our hourly price is $40 + tax per hour, per cleaner, and we estimate ___ hours for ___ cleaner(s). What day and time works for you?”',
      },
      {
        id: 'deposit',
        kind: 'choice',
        reply: true,
        title: 'Close the call',
        prompt: 'What do you say to finish the call?',
        scene: { type: 'call', name: 'Emma Wilson', sub: 'On call · (905) 555-0127', says: 'Friday at 10 in the morning works for me.' },
        options: [
          'Sounds good. We do require a $30 deposit to book. I will send you a confirmation text with all the details, so please reply back with your address.',
          'Great, you’re all booked for Friday!',
          'Okay, we’ll send a cleaner on Friday. You can pay everything after.',
          'Sounds good. Please send the full payment now to book.',
        ],
        answer: 0,
        why: 'End with: “Sounds good. We do require a $30 deposit to book. I will send you a confirmation text with all the details, so please reply back with your address.”',
      },
      {
        id: 'after',
        kind: 'order',
        title: 'After the call',
        prompt: 'The call is over. Put these steps in the right order.',
        items: ['Create the booking as a draft (Emma is a new client)', 'Open the draft, tap Booking Details, and send the confirmation text', 'When Emma replies with her name and address, add them to the booking', 'Follow the steps from the Cleanse Co app module'],
        why: 'New client: create the booking as a draft, send the confirmation text from Booking Details, add her name and address when she replies, then follow the steps from the Cleanse Co app module.',
      },
    ],
  },
}

export const SCENARIO_KEYS = Object.keys(TASKS)

const hid = (step: string, t: string) => createHash('sha1').update(`${step}\u0000${t}`).digest('hex').slice(0, 10)

function shuffle<T>(a: T[]) {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

const firstName = (me: string) => me.trim().split(/\s+/)[0] || 'there'

/** What the page gets: the steps, without the answers. */
export function publicScenario(key: string, me: string) {
  const t = TASKS[key]
  if (!t) return null
  const name = firstName(me)
  const sub = (s: string) => s.replaceAll('{me}', name)
  return {
    lead: t.lead,
    intro: t.intro ?? null,
    steps: t.steps.map((s) => {
      const base = { id: s.id, kind: s.kind, title: s.title, prompt: s.prompt, scene: s.scene ?? null }
      switch (s.kind) {
        case 'choice':
          return { ...base, reply: !!s.reply, options: shuffle(s.options.map((o) => ({ id: hid(s.id, o), t: sub(o) }))) }
        case 'multi':
          return { ...base, options: shuffle(s.options.map((o) => ({ id: hid(s.id, o), t: o }))) }
        case 'order': {
          const items = s.items.map((o) => ({ id: hid(s.id, o), t: o }))
          let mixed = shuffle(items)
          while (mixed.every((x, i) => x.id === items[i].id)) mixed = shuffle(items)
          return { ...base, items: mixed }
        }
        case 'fields':
          return { ...base, fields: s.fields.map(({ k, label, ph, pre, suf, num }) => ({ k, label, ph: ph ?? '', pre: pre ?? '', suf: suf ?? '', num: !!num })) }
        case 'channel':
          return { ...base, channels: CHANNELS.map((c) => ({ id: hid(s.id, c), t: c })), message: s.message ? { label: s.message.label, ph: s.message.ph } : null }
      }
    }),
  }
}

const Answer = z.union([z.string().max(3000), z.array(z.string().max(40)).max(20), z.record(z.string().max(40), z.string().max(3000))])
const State = z.record(z.string().max(40), Answer)

/** One check per step; every step must be right to pass. Null when the input isn't valid. */
export function checkScenario(key: string, raw: unknown): PracticeCheck[] | null {
  const t = TASKS[key]
  const parsed = State.safeParse(raw)
  if (!t || !parsed.success) return null
  const st = parsed.data
  return t.steps.map((s) => {
    const a = st[s.id]
    let ok = false
    let why = s.why
    switch (s.kind) {
      case 'choice':
        ok = typeof a === 'string' && a === hid(s.id, s.options[s.answer])
        break
      case 'multi': {
        const want = s.answer.map((i) => hid(s.id, s.options[i])).sort()
        const got = Array.isArray(a) ? [...new Set(a)].sort() : []
        ok = got.length === want.length && got.every((x, i) => x === want[i])
        break
      }
      case 'order':
        ok = Array.isArray(a) && a.length === s.items.length && s.items.every((o, i) => a[i] === hid(s.id, o))
        break
      case 'fields': {
        const v = a && typeof a === 'object' && !Array.isArray(a) ? a : {}
        const bad = s.fields.filter((f) => !f.ok(String(v[f.k] ?? '').trim()))
        ok = bad.length === 0
        if (!ok && s.fields.length > 1) why = `Check: ${bad.map((f) => low(f.label)).join(', ')}. ${s.why}`
        break
      }
      case 'channel': {
        const v = a && typeof a === 'object' && !Array.isArray(a) ? a : {}
        ok = v.ch === hid(s.id, s.answer) && (!s.message || s.message.ok(String(v.msg ?? '')))
        break
      }
    }
    return { id: s.id, title: s.title, at: '', ok, why }
  })
}

