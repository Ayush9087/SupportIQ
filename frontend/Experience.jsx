import React, { useState } from "react";
import {
  Check,
  ChevronRight,
  Package,
  Ticket,
  BookOpen,
  MessageSquare,
  Search,
  ArrowRight,
  Users,
  CheckCircle2,
  Inbox,
} from "lucide-react";

export function Find({ orders, tickets, docs, threads, open, history }) {
  const [term, setTerm] = useState("");
  const choices = [
    ...orders.map((order) => ({
      text: order.name,
      label: "#" + order.id + " · " + order.status,
      Icon: Package,
      action: () => open({ order }),
    })),
    ...tickets.map((ticket) => ({
      text: ticket.subject,
      label: ticket.id + " · " + ticket.status,
      Icon: Ticket,
      action: () => open({ ticket }),
    })),
    ...docs.map((doc) => ({
      text: doc.title,
      label: "Help article",
      extra: doc.body,
      Icon: BookOpen,
      action: () => open({ doc }),
    })),
    ...threads.map((m) => ({
      text: m.question,
      label: "Conversation",
      Icon: MessageSquare,
      action: () => history(m),
    })),
  ];
  const match = choices.filter((x) =>
    [x.label, x.text, x.extra]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  return (
    <>
      <h2>Search workspace</h2>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          match[0]?.action();
        }}
      >
        <Search />
        <input
          autoFocus
          aria-label="Search workspace"
          placeholder="Find orders, tickets, articles or chats"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </form>
      {!match.length ? (
        <p>No matches. Try a product name or order number.</p>
      ) : (
        match.map(({ text, label, Icon, action }, i) => (
          <button key={i} className="row" onClick={action}>
            <Icon />
            <span className="grow">
              {text}
              <small>{label}</small>
            </span>
            <ChevronRight />
          </button>
        ))
      )}
    </>
  );
}
export function Progress({ order }) {
  const { status, ordered, delivered, eta } = order;
  if (status === "Cancelled") return <p>This order was cancelled.</p>;
  const complete = status === "Delivered";
  const i = complete ? 2 : status === "Processing" ? 0 : 1;
  return (
    <section className="progress" aria-label="Order progress">
      <div className="steps">
        {[
          "Processing",
          status === "Delayed" ? "Delayed" : "In transit",
          "Delivered",
        ].map((x, j) => (
          <div
            className={j < i || complete ? "done" : j === i ? "current" : ""}
            aria-current={i === j ? "step" : undefined}
            key={j}
          >
            <span>{(j < i || complete) && <Check size={12} />}</span>
            {x}
          </div>
        ))}
      </div>
      <div className="dates">
        <div>
          <small>Order placed</small>
          {format(ordered)}
        </div>
        <div>
          <small>
            {complete
              ? "Delivered"
              : status === "Delayed"
                ? "Original estimate"
                : "Estimated delivery"}
          </small>
          {format(delivered || eta)}
        </div>
      </div>
    </section>
  );
}
export const format = (d) =>
  d
    ? new Date(d + "T12:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Unavailable";
export function hasStatus(row, status) {
  return (
    status === "All" ||
    (status === "Active" ? row.status !== "Resolved" : row.status === status)
  );
}
export function Filters({ rows, active, change, tickets }) {
  const options = tickets
    ? ["Active", "Open", "In review", "Resolved"]
    : ["Processing", "In transit", "Delivered", "Delayed", "Cancelled"];
  return (
    <div className="filters">
      {["All", ...options].map((v) => (
        <button key={v} aria-pressed={v === active} onClick={() => change(v)}>
          {v}{" "}
          <span>
            {v === "All"
              ? rows.length
              : rows.filter((o) => hasStatus(o, v)).length}
          </span>
        </button>
      ))}
    </div>
  );
}
export function Overview({ desk, docs, ticketRows, go }) {
  if (!desk) return <div className="loading">Loading workspace…</div>;
  const { tickets, customers, orders, logs } = desk;
  const statuses = [
    "Processing",
    "In transit",
    "Delivered",
    "Delayed",
    "Cancelled",
  ];
  const waiting = tickets.filter((x) => x.status !== "Resolved");
  const ratings = logs.filter((x) => x.feedback === 1 || x.feedback === -1);
  return (
    <>
      <div className="balance">
        {[
          [Inbox, "Active tickets", waiting.length, "Tickets"],
          [Package, "Orders", orders.length, "Orders"],
          [Users, "Customers", customers.length, "Customers"],
          [BookOpen, "Articles", docs.length, "Knowledge base"],
        ].map(([Icon, title, total, page]) => (
          <button
            key={title}
            onClick={() => go(page, page === "Tickets" ? "Active" : "All")}
          >
            <span>
              <Icon />
              {title}
            </span>
            <b>
              {total.toLocaleString("en-IN")}
              <ArrowRight size={16} />
            </b>
          </button>
        ))}
      </div>
      <div className="overviewGrid">
        <section>
          <div className="between">
            <h3>Latest tickets</h3>
            <button className="link" onClick={() => go("Tickets")}>
              View all <ChevronRight size={15} />
            </button>
          </div>
          {tickets.length ? (
            ticketRows(tickets.slice(0, 6))
          ) : (
            <div className="quiet">
              <CheckCircle2 />
              <b>Your queue is clear</b>
              <p>
                Customer requests will appear here as soon as they’re submitted.
              </p>
            </div>
          )}
        </section>
        <section>
          <h3>Order status</h3>
          {statuses.map((st) => {
            const n = orders.filter((x) => x.status === st).length;
            return (
              <button
                key={st}
                className="barRow"
                onClick={() => go("Orders", st)}
              >
                <span>{st}</span>
                <span className="track">
                  <i
                    className={st.split(" ")[0]}
                    style={{ width: (100 * n) / (orders.length || 1) + "%" }}
                  />
                </span>
                <b>{n}</b>
              </button>
            );
          })}
          <h3>Assistant feedback</h3>
          <p>
            {logs.length} {logs.length === 1 ? "answer" : "answers"} ·{" "}
            {ratings.length} {ratings.length === 1 ? "rating" : "ratings"}
          </p>
          <p>
            {ratings.length
              ? Math.round(
                  (100 * ratings.filter((l) => l.feedback === 1).length) /
                    ratings.length,
                ) + "% of ratings were helpful."
              : "No ratings received yet."}
          </p>
        </section>
      </div>
    </>
  );
}
