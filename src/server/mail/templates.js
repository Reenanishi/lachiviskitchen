// Plain-text email templates. Each returns an array of { to, subject, text, replyTo? }.
// Add a new export here and call notify(ctx, 'name', data) from a route.
import { formatMoney } from '../format.js';

const owner = (env) => env.OWNER_EMAIL;
const site = (env) => env.SITE_NAME || "La Chivis's Kitchen";

export function welcome(env, { user }) {
  return [{
    to: user.email,
    subject: `Welcome to ${site(env)}`,
    text: `Hi ${user.name},\n\nThanks for joining ${site(env)}! You can now order, book a conversation or catering day, and swap with other members.\n\n- ${site(env)}`,
  }];
}

export function bookingCreated(env, { booking, user }) {
  const what = booking.type === 'catering' ? 'Catering day' : 'Conversation';
  const when = booking.slot ? `${booking.date} at ${booking.slot}` : booking.date;
  const details = `${what}: ${when}${booking.guests ? `\nGuests: ${booking.guests}` : ''}${booking.notes ? `\nNotes: ${booking.notes}` : ''}`;
  return [
    {
      to: user.email,
      subject: `${what} request received (${when})`,
      text: `Hi ${user.name},\n\nWe received your request:\n\n${details}\n\nWe will confirm shortly. You can manage it from your account page.\n\n- ${site(env)}`,
    },
    {
      to: owner(env),
      replyTo: user.email,
      subject: `New ${what.toLowerCase()} booking: ${when}`,
      text: `${user.name} <${user.email}>${user.phone ? ` / ${user.phone}` : ''}\n\n${details}`,
    },
  ];
}

export function orderCreated(env, { order, items, user }) {
  const lines = items.map((i) => `  ${i.quantity} x ${i.name} (${formatMoney(i.price_cents)})`).join('\n');
  const body = `Order #${order.id} (${order.fulfilment}${order.needed_by ? `, needed by ${order.needed_by}` : ''})\n${lines}\nTotal: ${formatMoney(order.total_cents)}${order.notes ? `\nNotes: ${order.notes}` : ''}`;
  return [
    {
      to: user.email,
      subject: `We got your order #${order.id}`,
      text: `Hi ${user.name},\n\nThank you! Here is what we received:\n\n${body}\n\nPayment is collected at pickup/delivery. We will confirm soon.\n\n- ${site(env)}`,
    },
    {
      to: owner(env),
      replyTo: user.email,
      subject: `New order #${order.id} from ${user.name}`,
      text: `${user.name} <${user.email}>${user.phone ? ` / ${user.phone}` : ''}\n\n${body}`,
    },
  ];
}

export function statusChanged(env, { kind, id, status, user }) {
  return [{
    to: user.email,
    subject: `Your ${kind} #${id} is now ${status}`,
    text: `Hi ${user.name},\n\nYour ${kind} #${id} status is now: ${status}.\n\n- ${site(env)}`,
  }];
}

export function chatMessage(env, { user, body }) {
  return [{
    to: owner(env),
    replyTo: user.email,
    subject: `New chat message from ${user.name}`,
    text: `${user.name} <${user.email}> wrote:\n\n${body}\n\nReply from the Owner tab on the site.`,
  }];
}

export function swapOffer(env, { swap, offer, owner: swapOwner, offerer }) {
  return [{
    to: swapOwner.email,
    replyTo: offerer.email,
    subject: `New swap offer for "${swap.title}"`,
    text: `${offerer.name} offered: ${offer.offered}\n${offer.message ? `\n"${offer.message}"\n` : ''}\nOpen the Swap page to accept or decline.`,
  }];
}

export function swapDecision(env, { swap, offer, decision, offerer }) {
  return [{
    to: offerer.email,
    subject: `Your swap offer was ${decision}`,
    text: `Your offer of "${offer.offered}" for "${swap.title}" was ${decision}.`,
  }];
}
