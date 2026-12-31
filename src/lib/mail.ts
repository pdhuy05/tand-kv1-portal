import nodemailer from "nodemailer";

export function getMailConfig() {
  const env = process.env;
  const port = Number(env.SMTP_PORT) || 587;
  const user = (env.SMTP_USER || "").trim();
  return {
    host: (env.SMTP_HOST || "").trim(),
    port,
    secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465,
    user,
    pass: env.SMTP_PASS || "",
    from: env.MAIL_FROM || user,
  };
}

export function makeTransport(c: ReturnType<typeof getMailConfig>) {
  return nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.secure,
    auth: { user: c.user, pass: c.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}