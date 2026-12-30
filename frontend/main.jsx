import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import {
  Plus,
  ArrowUpRight,
  PanelLeft,
  Package,
  Ticket,
  BookOpen,
  MessagesSquare,
  MessageSquare,
  History,
  Settings2,
  Search,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Check,
  X,
  LoaderCircle,
  LogOut,
  ThumbsUp,
  ThumbsDown,
  FileText,
  RotateCcw,
  Truck,
  Wallet,
  HelpCircle,
  LayoutDashboard,
  Users,
  Activity,
  Upload,
  ArrowLeft,
  ShoppingBag,
  Send,
  UserRound,
  LifeBuoy,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/manrope/index.css";
import {
  Find,
  Overview,
  Progress,
  Filters,
  format,
  hasStatus,
} from "./Experience";
import "./style.css";

const base = import.meta.env.VITE_API_BASE || "";
let auth,
  token = "";
async function api(path, data, method) {
  const form = data instanceof FormData;
  const r = await fetch(base + "/api/" + path, {
    method: method || (data ? "POST" : "GET"),
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(data && !form ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? data : data ? JSON.stringify(data) : undefined,
  });
  const result = await r.json();
  if (!r.ok)
    throw Error(
      typeof result.detail === "string"
        ? result.detail
        : "Check your input and try again.",
    );
  return result;
}
const day = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
function Product({ item }) {
  const photo = item.name.includes("Speaker") ? "speaker" : item.kind;
  return (
    <div className={"product " + photo}>
      {["audio", "watch", "speaker", "bag", "shoe"].includes(photo) ? (
        <img alt="" src={"/products/" + photo + ".jpg"} />
      ) : (
        <ShoppingBag />
      )}
    </div>
  );
}
function Badge({ label }) {
  return (
    <span className={"badge " + label.split(" ")[0]}>
      <i />
      {label}
    </span>
  );
}
function ReplyContent({ reply, open }) {
  const order = reply.order;
  if (!order) return <p>{reply.answer}</p>;
  const delivered = order.status === "Delivered";
  const cancelled = order.status === "Cancelled";
  const date = cancelled
    ? order.ordered
    : delivered
      ? order.delivered
      : order.eta;
  const label = cancelled
    ? "Ordered"
    : delivered
      ? "Delivered on"
      : order.status === "Delayed"
        ? "Original estimate"
        : "Estimated delivery";
  // Older messages stored the same fixed order summary as the first paragraph.
  const prefix = order.name + " (#" + order.id + ")";
  const summary =
    reply.order_summary ||
    (reply.answer.startsWith(prefix) ? reply.answer.split("\n\n")[0] : "");
  const body = reply.answer.startsWith(summary)
    ? reply.answer.slice(summary.length).trim()
    : reply.answer;
  return (
    <>
      <button className="shipment" onClick={open}>
        <span className="shipmentHead">
          <span className="shipmentDate">
            {label}
            <time dateTime={date || undefined}>{format(date)}</time>
          </span>
          <Badge label={order.status} />
        </span>
        <span className="shipmentItem">
          <Product item={order} />
          <span>
            <b>{order.name}</b>
            <small>
              #{order.id} · ₹{order.price.toLocaleString("en-IN")}
            </small>
          </span>
          <ChevronRight size={18} />
        </span>
      </button>
      {body && <p>{body}</p>}
    </>
  );
}

function Brand() {
  return (
    <div className="brand">
      <img src="/logo.svg" width="34" alt="" />
      Support<span>IQ</span>
    </div>
  );
}
function Login({ config }) {
  const [register, set] = useState(false),
    [info, msg] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    wait(true);
    msg("");
    let values = Object.fromEntries(new FormData(e.target));
    try {
      const { error } =
        await auth.auth[register ? "signUp" : "signInWithPassword"](values);
      if (error) throw error;
      if (register) msg("Check your email to confirm your account.");
    } catch (err) {
      msg(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="login">
      <form className="box stack" onSubmit={submit}>
        <Brand />
        <h1>{register ? "Create account" : "Sign in"}</h1>
        <label>
          Email
          <input type="email" name="email" required />
        </label>
        <label>
          Password
          <input type="password" name="password" minLength="8" required />
        </label>
        <button className="primary" disabled={busy}>
          {register ? "Sign up" : "Sign in"}
        </button>
        <button type="button" onClick={() => set(!register)}>
          {register ? "Back to sign in" : "Create an account"}
        </button>
        {info}
      </form>
    </main>
  );
}
function App() {
  const [config, setConfig] = useState(),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    api("config")
      .then((c) => {
        setConfig(c);
        if (c.mode === "demo") setReady(true);
        else {
          auth = createClient(c.url, c.key);
          auth.auth.onAuthStateChange((_, s) => {
            token = s?.access_token || "";
            setReady(!!s);
          });
        }
      })
      .catch((e) => setError(e.message));
  }, []);
  if (error) return <main className="login">Backend unavailable. {error}</main>;
  return !config ? (
    <main className="login">
      <Brand />
    </main>
  ) : ready ? (
    <Workspace />
  ) : (
    <Login config={config} />
  );
}

const clientNav = [
  ["Assistant", MessagesSquare],
  ["My orders", Package],
  ["My tickets", Ticket],
  ["Help center", BookOpen],
];
const adminNav = [
  ["Overview", LayoutDashboard],
  ["Tickets", Ticket],
  ["Orders", Package],
  ["Customers", Users],
  ["Knowledge base", BookOpen],
  ["Evaluations", Activity],
];
const choices = [
  ["Track order", Truck, "purple", "Where is my order?"],
  ["Return an item", RotateCcw, "blue", "Can I return this item?"],
  ["Refund status", Wallet, "orange", "When will I get my refund?"],
  ["Get support", LifeBuoy, "green", "I need help from a human agent."],
];
function Workspace() {
  const [h, home] = useState(),
    [a, admin] = useState(),
    [page, setPage] = useState("Assistant"),
    [thread, setThread] = useState(""),
    [item, select] = useState(null),
    [q, input] = useState(""),
    [dialog, show] = useState(),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false),
    [side, toggle] = useState(false),
    [draft, sent] = useState(""),
    [query, filter] = useState(""),
    [report, results] = useState(),
    [offset, skip] = useState(0),
    [status, setStatus] = useState("All");
  const bottom = useRef(),
    field = useRef(),
    modal = useRef();
  const manager = adminNav.some(([n]) => n === page);
  async function refresh(all = manager) {
    const [data, desk] = await Promise.all([
      api("home"),
      all ? api("admin") : null,
    ]);
    home(data);
    if (desk) admin(desk);
  }
  async function run(fn) {
    if (busy) return;
    warn("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      warn(e.message);
    } finally {
      setBusy(false);
      sent("");
    }
  }
  useEffect(() => {
    run(() => refresh());
  }, []);
  useEffect(() => {
    if (dialog) modal.current?.showModal();
    else modal.current?.close();
  }, [dialog]);
  useEffect(() => {
    const end = bottom.current;
    if (!thread || !end) return;
    const latest = end.previousElementSibling;
    const answer = latest?.querySelector(".answer");
    if (
      answer &&
      answer.offsetHeight > end.closest(".scroll").clientHeight - 32
    ) {
      answer.scrollIntoView({ block: "start" });
    } else {
      end.scrollIntoView({ block: "end" });
    }
  }, [thread, h?.messages.length, draft, page]);
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") toggle(false);
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        h &&
        !manager &&
        !dialog
      ) {
        e.preventDefault();
        show({ find: true });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [h, manager, dialog]);
  useEffect(() => {
    if (dialog?.find) modal.current?.querySelector("input")?.focus();
  }, [dialog]);
  function go(p, by = "All") {
    setStatus(by);

    setPage(p);
    filter("");
    skip(0);
    show(null);
    warn("");
    if (innerWidth <= 820) toggle(false);
    if (adminNav.some(([n]) => p === n)) run(() => refresh(true));
    else if (p !== "Assistant") run(() => refresh(false));
  }
  function chat(t = "", order = null) {
    setThread(t);
    go("Assistant");
    input("");
    select(order);
  }
  function ask(question, order = item) {
    let text = question.trim();
    if (!text || busy) return;
    const id = thread || crypto.randomUUID();
    setThread(id);
    go("Assistant");
    input("");
    sent(text);
    select(order);
    run(async () => {
      try {
        const message = await api("ask", {
          thread: id,
          question: text,
          order_id: order?.id || "",
        });
        const updatedOrder = message.reply.order;
        select(updatedOrder);
        home((prev) => ({
          ...prev,
          messages: [...prev.messages, message],
          orders: updatedOrder
            ? prev.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
            : prev.orders,
        }));
      } catch (e) {
        input(text);
        throw e;
      }
    });
  }
  function submitTicket(e) {
    e.preventDefault();
    const details = new FormData(e.target).get("details");
    run(async () => {
      await api("tickets", {
        message: dialog.message.id,
        details,
        confirmed: true,
      });
      await refresh(false);
      go("My tickets");
    });
  }
  function update(path, data) {
    run(async () => {
      await api("admin/" + path, data, "PATCH");
      await refresh(true);
      show(null);
    });
  }
  function upload(e) {
    let file = e.target.files[0];
    if (!file) return;
    let f = new FormData();
    f.append("file", file);
    e.target.value = "";
    run(async () => {
      await api("admin/policies", f);
      await refresh(true);
    });
  }
  if (!h)
    return (
      <main className="login">
        {error ? (
          <div>
            {error}
            <button onClick={() => location.reload()}>Retry</button>
            {auth && (
              <button onClick={() => auth.auth.signOut()}>Sign out</button>
            )}
          </div>
        ) : (
          <Brand />
        )}
      </main>
    );
  const msgs = h.messages.filter((m) => m.thread === thread);
  const threads = [...new Set(h.messages.map((m) => m.thread).reverse())].map(
    (id) => h.messages.find((m) => m.thread === id),
  );
  const demo = h.config.mode === "demo";
  const tickets = manager ? a?.tickets || [] : h.tickets;
  const orders = manager ? a?.orders || [] : h.orders;
  const list = (
    {
      "My tickets": tickets,
      Tickets: tickets,
      Orders: orders,
      "My orders": orders,
      Customers: a?.customers,
      "Knowledge base": h.docs,
      "Help center": h.docs,
      "Chat history": threads,
    }[page] || []
  ).filter(
    (x) =>
      hasStatus(x, status) &&
      Object.values(x).some(
        (v) =>
          typeof v === "string" &&
          v
            .toLowerCase()
            .includes(query.trim().toLowerCase().replace(/^#/, "")),
      ),
  );
  const details = dialog?.order;
  const t = dialog?.ticket;
  const userName = h.profile.name;
  const ticketRows = (rows) =>
    rows.map((x) => (
      <button className="row" key={x.id} onClick={() => show({ ticket: x })}>
        <Ticket />
        <span className="grow">
          <b>{x.subject}</b>
          <small>
            {x.id} · {day(x.created.slice(0, 10))}
          </small>
        </span>
        <Badge label={x.status} />
        <ChevronRight />
      </button>
    ));
  const orderRows = (rows) =>
    rows.map((x) => (
      <button className="row" key={x.id} onClick={() => show({ order: x })}>
        <Product item={x} />
        <span className="grow">
          <b>{x.name}</b>
          <small>
            #{x.id} · ₹{x.price.toLocaleString("en-IN")}
          </small>
        </span>
        <span className="arrival">
          {x.status === "Cancelled"
            ? "Ordered"
            : x.delivered
              ? "Delivered"
              : x.status === "Delayed"
                ? "Original estimate"
                : "Expected"}{" "}
          {format(x.status === "Cancelled" ? x.ordered : x.delivered || x.eta)}
        </span>
        <Badge label={x.status} />
        <ChevronRight />
      </button>
    ));
  const composer = (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        ask(q);
      }}
    >
      <textarea
        aria-label="Support question"
        ref={field}
        rows="2"
        maxLength={650}
        placeholder={
          item
            ? "Ask about " + item.name + "…"
            : "Ask a question or describe your issue…"
        }
        value={q}
        onChange={(e) => input(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            ask(q);
          }
        }}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          className="picker"
          onClick={() => show({ pick: true })}
        >
          <Package />
          {item ? "#" + item.id : "Select order"}
          <ChevronDown size={14} />
        </button>
        {item && (
          <button
            type="button"
            className="clearOrder"
            aria-label="Clear order"
            onClick={() => select(null)}
          >
            <X />
          </button>
        )}
        <button
          className="send"
          aria-label="Send question"
          disabled={!q.trim() || busy}
        >
          {busy ? <LoaderCircle className="spin" /> : <Send size={19} />}
        </button>
      </div>
    </form>
  );
  return (
    <div className={"shell " + (side ? "changed" : "")}>
      {side && (
        <button
          aria-label="Close navigation"
          className="overlay"
          onClick={() => toggle(false)}
        />
      )}
      <aside>
        <Brand />
        {!manager && (
          <button
            className="primary new"
            onClick={() => {
              chat();
              requestAnimationFrame(() => field.current?.focus());
            }}
          >
            <Plus />
            New chat
          </button>
        )}
        <div className="groupTitle">
          {manager ? "Admin console" : "Workspace"}
        </div>
        <nav>
          {(manager ? adminNav : clientNav).map(([name, I]) => (
            <button
              key={name}
              onClick={() => go(name)}
              aria-current={name === page ? "page" : undefined}
              className={name === page ? "active" : ""}
            >
              <I />
              {name}
              {name === "My tickets" &&
                h.tickets.filter((t) => t.status !== "Resolved").length > 0 && (
                  <span className="count">
                    {h.tickets.filter((t) => t.status !== "Resolved").length}
                  </span>
                )}
            </button>
          ))}
        </nav>
        {!manager && (
          <>
            <div className="history groupTitle">
              Recent chats{" "}
              <button title="Chat history" onClick={() => go("Chat history")}>
                <History size={16} />
              </button>
            </div>
            <div className="recent">
              {!threads.length && (
                <small>Your conversations will appear here.</small>
              )}
              {threads.slice(0, 10).map((m) => (
                <button
                  key={m.thread}
                  onClick={() =>
                    chat(
                      m.thread,
                      h.messages.filter((n) => n.thread === m.thread).at(-1)
                        .reply.order,
                    )
                  }
                >
                  <MessageSquare size={16} />
                  <span className="truncate">{m.question}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <div className="foot">
          {h.profile.admin && (
            <button
              className="switch"
              onClick={() => go(manager ? "Assistant" : "Overview")}
            >
              {manager ? <ArrowLeft /> : <Settings2 />}
              {manager ? "Customer view" : "Admin console"}
              <ChevronRight size={15} />
            </button>
          )}
          <div className="person">
            <span className="avatar">
              {userName
                .split(" ")
                .slice(0, 2)
                .map((n) => n[0])
                .join("")
                .toUpperCase()}
            </span>
            <span className="grow truncate">
              <b>{userName}</b>
              <small>{manager ? "Administrator" : "Customer"}</small>
            </span>
            {auth && (
              <button title="Sign out" onClick={() => auth.auth.signOut()}>
                <LogOut />
              </button>
            )}
          </div>
        </div>
      </aside>
      <main className="stage">
        <header>
          <button aria-label="Toggle navigation" onClick={() => toggle(!side)}>
            <PanelLeft />
          </button>
          <i className="sep" />
          <strong>{page === "Assistant" ? "Support assistant" : page}</strong>
          {!manager && (
            <button
              className="lookup"
              aria-label="Search workspace"
              onClick={() => show({ find: true })}
            >
              <Search size={16} />
              <span>Search</span>
              <kbd>Ctrl K</kbd>
            </button>
          )}
          <button className="mode" onClick={() => show({ info: true })}>
            <i />
            {demo ? "Demo mode" : "Connected"}
          </button>
          <button
            aria-label="About SupportIQ"
            onClick={() => show({ info: true })}
          >
            <HelpCircle />
          </button>
        </header>
        {error && !dialog && (
          <div role="alert" className="error">
            {error}
            <button onClick={() => warn("")}>
              <X />
            </button>
          </div>
        )}
        {page === "Assistant" ? (
          !msgs.length && !draft ? (
            <div className="welcome scroll">
              <section className="start">
                <img className="plane" src="/plane.svg" alt="" />
                <h1>Hi {userName.split(" ")[0]}, how can I help?</h1>
                <p>
                  Track a delivery, start a return or get help with your order.
                </p>
                {composer}
                <div className="actions">
                  {choices.map(([name, I, tone, text], i) => (
                    <button
                      key={name}
                      onClick={() =>
                        i < 3 && !item
                          ? show({ pick: true, ask: text })
                          : i === 3
                            ? show({ contact: true })
                            : ask(text)
                      }
                    >
                      <span className={tone}>
                        <I size={20} />
                      </span>
                      <b>{name}</b>
                    </button>
                  ))}
                </div>
                {h.orders.length > 0 && (
                  <div className="last">
                    <div className="between">
                      <h2>Recent orders</h2>
                      <button className="link" onClick={() => go("My orders")}>
                        View all <ChevronRight size={15} />
                      </button>
                    </div>
                    <div className="quick">
                      {orderRows(
                        [...h.orders]
                          .sort((a, b) => b.ordered.localeCompare(a.ordered))
                          .slice(0, 3),
                      )}
                    </div>
                  </div>
                )}
                {h.tickets.some((t) => t.status !== "Resolved") && (
                  <section className="last">
                    <div className="between">
                      <h2>Active tickets</h2>
                      <button className="link" onClick={() => go("My tickets")}>
                        View all <ChevronRight size={15} />
                      </button>
                    </div>
                    {ticketRows(
                      h.tickets
                        .filter((t) => t.status !== "Resolved")
                        .slice(0, 2),
                    )}
                  </section>
                )}
              </section>
            </div>
          ) : (
            <div className="conversation">
              <div className="scroll">
                <div className="log" aria-live="polite">
                  {msgs.map((m) => (
                    <article key={m.id}>
                      <div className="question">{m.question}</div>
                      <div className="answer">
                        <img src="/logo.svg" alt="" width="29" />
                        <div className="grow">
                          <strong>SupportIQ</strong>
                          <ReplyContent
                            reply={m.reply}
                            open={() =>
                              show({
                                order:
                                  h.orders.find(
                                    (o) => o.id === m.reply.order.id,
                                  ) || m.reply.order,
                              })
                            }
                          />
                          {m.reply.sources.map((x) => (
                            <button
                              key={x.id}
                              className="source"
                              onClick={() => show({ doc: x })}
                            >
                              <FileText />
                              {x.title}
                              <ArrowUpRight size={15} />
                            </button>
                          ))}
                          <div className="tools">
                            <button
                              className="link"
                              onClick={() =>
                                h.tickets.some((x) => x.message === m.id)
                                  ? go("My tickets")
                                  : show({ message: m })
                              }
                            >
                              <Ticket />
                              {h.tickets.some((x) => x.message === m.id)
                                ? "View tickets"
                                : "Create ticket"}
                            </button>
                            {[1, -1].map((v, i) => {
                              let I = i ? ThumbsDown : ThumbsUp;
                              return (
                                <button
                                  key={v}
                                  disabled={busy}
                                  aria-label={i ? "Not helpful" : "Helpful"}
                                  aria-pressed={m.feedback === v}
                                  onClick={() =>
                                    run(async () => {
                                      const value = m.feedback === v ? 0 : v;
                                      await api("feedback/" + m.id, { value });
                                      home((prev) => ({
                                        ...prev,
                                        messages: prev.messages.map((row) =>
                                          row.id === m.id
                                            ? { ...row, feedback: value }
                                            : row,
                                        ),
                                      }));
                                    })
                                  }
                                >
                                  <I size={16} />
                                </button>
                              );
                            })}
                            <small
                              className="replyMeta"
                              title="Assistant processing time"
                            >
                              {m.reply.provider} ·{" "}
                              {m.reply.ms < 1000
                                ? m.reply.ms + " ms"
                                : (m.reply.ms / 1000).toFixed(1) + " s"}
                            </small>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                  {draft && (
                    <>
                      <div className="question">{draft}</div>
                      <div className="flex gap-2">
                        <LoaderCircle className="spin" />
                        Checking support records…
                      </div>
                    </>
                  )}
                  <div ref={bottom} />
                </div>
              </div>
              <div className="dock">{composer}</div>
            </div>
          )
        ) : (
          <div className="scroll">
            <section className="section" key={page}>
              <div className="between">
                <h1>{page}</h1>
                {page === "Knowledge base" && (
                  <label className="primary">
                    <Upload />
                    Upload PDF
                    <input
                      type="file"
                      accept=".pdf"
                      hidden
                      disabled={busy}
                      onChange={upload}
                    />
                  </label>
                )}
                {page === "My tickets" && (
                  <button
                    className="primary"
                    onClick={() => show({ contact: true })}
                  >
                    <Plus />
                    New ticket
                  </button>
                )}
              </div>
              {page === "Overview" ? (
                <Overview
                  desk={a}
                  docs={h.docs}
                  ticketRows={ticketRows}
                  go={go}
                />
              ) : page === "Evaluations" ? (
                <>
                  <p>
                    Check 20 English and Hinglish policy questions against
                    expected sources and key phrases. This tests the local
                    pipeline, without Gemini.
                  </p>
                  <button
                    className="primary mt-6"
                    disabled={busy}
                    onClick={() =>
                      run(async () => results(await api("admin/evaluate", {})))
                    }
                  >
                    {busy ? "Checking…" : "Run evaluation"}
                  </button>
                  {report && (
                    <>
                      <h3>{report.search}</h3>
                      <div className="stats">
                        {[
                          ["Source match", "source"],
                          ["Key phrase", "content"],
                          ["Tool selection", "tool"],
                        ].map(([n, k]) => (
                          <div key={k} className="box">
                            {n}
                            <h2>{report.rows.filter((x) => x[k]).length}/20</h2>
                          </div>
                        ))}
                      </div>
                      {report.rows.map((r) => (
                        <div className="row" key={r.question}>
                          <div className="grow">
                            {r.question}
                            <small>
                              Expected · {r.expected} · {r.ms} ms
                            </small>
                          </div>
                          {r.source && r.content && r.tool ? (
                            <Check />
                          ) : (
                            <small>
                              Check{" "}
                              {["source", "content", "tool"]
                                .filter((k) => !r[k])
                                .join(", ")}
                            </small>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </>
              ) : (
                <>
                  <div className="search">
                    <Search />
                    <input
                      aria-label="Search"
                      placeholder={"Search " + page.toLowerCase()}
                      value={query}
                      onChange={(e) => {
                        filter(e.target.value);
                        skip(0);
                      }}
                    />
                  </div>
                  {/(orders|tickets)$/i.test(page) && (
                    <Filters
                      active={status}
                      tickets={/tickets$/i.test(page)}
                      rows={/tickets$/i.test(page) ? tickets : orders}
                      change={(v) => {
                        setStatus(v);
                        skip(0);
                      }}
                    />
                  )}
                  {list.length === 0 && (
                    <div className="quiet">
                      {query || status !== "All" ? (
                        <>
                          <Search />
                          <b>No matching results</b>
                          <button
                            className="link"
                            onClick={() => {
                              filter("");
                              setStatus("All");
                              skip(0);
                            }}
                          >
                            Clear filters
                          </button>
                        </>
                      ) : (
                        <>
                          <MessagesSquare />
                          <b>
                            {page === "My tickets"
                              ? "No tickets yet"
                              : page === "Chat history"
                                ? "No conversations yet"
                                : "No records yet"}
                          </b>
                          {!manager && (
                            <button className="link" onClick={() => chat()}>
                              Start a conversation <ArrowUpRight size={16} />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {page.toLowerCase().includes("tickets")
                    ? ticketRows(list.slice(offset, offset + 15))
                    : page.toLowerCase().includes("orders")
                      ? orderRows(list.slice(offset, offset + 15))
                      : list.slice(offset, offset + 15).map((x) =>
                          x.title ? (
                            <button
                              className="row"
                              key={x.id}
                              onClick={() => show({ doc: x })}
                            >
                              <BookOpen />
                              <b className="grow">{x.title}</b>
                              <ChevronRight />
                            </button>
                          ) : x.question ? (
                            <button
                              className="row"
                              key={x.id}
                              onClick={() =>
                                chat(
                                  x.thread,
                                  h.messages
                                    .filter((m) => m.thread === x.thread)
                                    .at(-1).reply.order,
                                )
                              }
                            >
                              <MessageSquare />
                              <span className="grow">{x.question}</span>
                              <ChevronRight />
                            </button>
                          ) : (
                            <button
                              className="row"
                              key={x.id}
                              onClick={() => show({ person: x })}
                            >
                              <UserRound />
                              <span className="grow">
                                {x.name}
                                <small>{x.id}</small>
                              </span>
                              <ChevronRight />
                            </button>
                          ),
                        )}
                  {list.length > 15 && (
                    <div className="between mt-6">
                      <button
                        disabled={!offset}
                        onClick={() => skip(offset - 15)}
                      >
                        <ChevronLeft />
                        Prev
                      </button>
                      {offset + 1}–{Math.min(offset + 15, list.length)} of{" "}
                      {list.length}
                      <button
                        disabled={offset + 15 >= list.length}
                        onClick={() => skip(offset + 15)}
                      >
                        Next
                        <ChevronRight />
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </main>
      <dialog
        ref={modal}
        onCancel={() => show(null)}
        aria-label="Support details"
        onClick={(e) => {
          if (e.target === modal.current) {
            const r = e.target.getBoundingClientRect();
            if (
              e.clientX < r.left ||
              e.clientX > r.right ||
              e.clientY < r.top ||
              e.clientY > r.bottom
            )
              show(null);
          }
        }}
      >
        <button className="close" aria-label="Close" onClick={() => show(null)}>
          <X />
        </button>
        {dialog?.find && (
          <Find
            orders={h.orders}
            tickets={h.tickets}
            threads={threads}
            docs={h.docs}
            open={show}
            history={(m) =>
              chat(
                m.thread,
                h.messages.filter((n) => n.thread === m.thread).at(-1).reply
                  .order,
              )
            }
          />
        )}
        {dialog?.info && (
          <>
            <Brand />
            <h3>{demo ? "Local demo" : "Customer workspace"}</h3>
            <p>
              {demo
                ? "This demo uses fictional orders and a shared local account. No real purchases or refunds are made."
                : "Only your own orders and tickets are visible."}
            </p>
            <p>
              {h.config.ai} assistant ·{" "}
              {h.config.hybrid ? "BM25 + MiniLM" : "BM25 search"}
            </p>
          </>
        )}
        {dialog?.doc && (
          <>
            <h2>{dialog.doc.title}</h2>
            <p className="whitespace-pre-wrap">{dialog.doc.body}</p>
            <button
              className="link mt-6"
              onClick={() => {
                chat();
                input("Tell me about " + dialog.doc.title);
              }}
            >
              Ask a follow-up <ArrowUpRight />
            </button>
          </>
        )}
        {dialog?.pick && (
          <>
            <h2>Choose an order</h2>
            {dialog.ask && (
              <button
                className="link my-4"
                onClick={() => ask(dialog.ask, null)}
              >
                Ask without an order
              </button>
            )}
            {!h.orders.length && <p>No orders in this account.</p>}
            {h.orders.map((x) => (
              <button
                key={x.id}
                className="row"
                onClick={() => {
                  select(x);
                  show(null);
                  if (dialog.ask) ask(dialog.ask, x);
                  else requestAnimationFrame(() => field.current?.focus());
                }}
              >
                <Product item={x} />
                <span className="grow">
                  <b>{x.name}</b>
                  <small>
                    #{x.id} · {x.status}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </>
        )}
        {details && (
          <>
            <h2>#{details.id}</h2>
            <div className="row">
              <Product item={details} />
              <b className="grow">{details.name}</b>
              <Badge label={details.status} />
            </div>
            <Progress order={details} />
            <div className="total">
              Order total <b>₹{details.price.toLocaleString("en-IN")}</b>
            </div>
            {manager ? (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  update(
                    "orders/" + details.id,
                    Object.fromEntries(new FormData(e.target)),
                  );
                }}
              >
                <label>
                  Order status
                  <select name="status" defaultValue={details.status}>
                    {[
                      "Processing",
                      "In transit",
                      "Delivered",
                      "Delayed",
                      "Cancelled",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <button className="primary" disabled={busy}>
                  Save status
                </button>
              </form>
            ) : (
              <div className="stack">
                <button
                  className="primary"
                  onClick={() => ask("Track my order #" + details.id, details)}
                >
                  Track this order
                </button>
                <button
                  className="secondary"
                  onClick={() =>
                    ask(
                      "Can I return #" + details.id + " for a refund?",
                      details,
                    )
                  }
                >
                  Return or refund help
                </button>
              </div>
            )}
          </>
        )}
        {dialog?.contact && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.target);
              ask(
                data.get("text"),
                h.orders.find((o) => o.id === data.get("order")) || null,
              );
            }}
          >
            <h2>Get support</h2>
            <label>
              Related order
              <select name="order" defaultValue={item?.id || ""}>
                <option value="">General question</option>
                {h.orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {o.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              What happened?
              <textarea
                name="text"
                required
                minLength="4"
                maxLength="650"
                rows="4"
              />
            </label>
            <p>
              Check the assistant’s answer, then select Create ticket to contact
              a person.
            </p>
            <button className="primary">Ask assistant</button>
          </form>
        )}
        {dialog?.message && (
          <form className="stack" onSubmit={submitTicket}>
            <h2>Confirm support ticket</h2>
            <p>
              {dialog.message.reply.order?.id || "General support"} · This sends
              a request for review. It won’t change an order or issue a refund.
            </p>
            <label>
              Details
              <textarea
                name="details"
                rows="4"
                required
                minLength="4"
                maxLength="1000"
                defaultValue={dialog.message.question}
              />
            </label>
            <button className="primary" disabled={busy}>
              Confirm and send
            </button>
          </form>
        )}
        {t && (
          <>
            <h2>{t.id}</h2>
            <Badge label={t.status} />
            <p>
              {t.order_id} {t.details}
            </p>
            {manager ? (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  update(
                    "tickets/" + t.id,
                    Object.fromEntries(new FormData(e.target)),
                  );
                }}
              >
                <label>
                  Status
                  <select name="status" defaultValue={t.status}>
                    {["Open", "In review", "Resolved"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Reply to customer
                  <textarea
                    name="note"
                    required
                    maxLength="1200"
                    defaultValue={t.note}
                  />
                </label>
                <button disabled={busy} className="primary">
                  Save reply
                </button>
              </form>
            ) : (
              <>
                <h3>Support reply</h3>
                <p>
                  {t.note || "Waiting for a team member to review your ticket."}
                </p>
              </>
            )}
          </>
        )}
        {dialog?.person && (
          <>
            <h2>{dialog.person.name}</h2>
            <h3>Orders</h3>
            {orderRows(orders.filter((o) => o.owner === dialog.person.id))}
            <h3>Tickets</h3>
            {ticketRows(tickets.filter((o) => o.owner === dialog.person.id))}
          </>
        )}
        {error && <p className="error">{error}</p>}
      </dialog>
    </div>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
