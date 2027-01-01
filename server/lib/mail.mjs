/**
 * SMTP 邮件发送（周报通知）。
 *
 * 仅当后台「系统设置 → 集成 → 邮件服务」配置完整时可用；
 * 任何失败都原样返回上游错误，不伪造发送成功。
 */
import nodemailer from 'nodemailer'
import { getIntegrations, integrationSecret } from './integrations.mjs'

function notConfigured(message = '邮件服务未配置，请先在「系统设置 → 集成」填写 SMTP') {
  return Object.assign(new Error(message), { status: 503, code: 'SMTP_NOT_CONFIGURED' })
}

export async function smtpTransport() {
  const { smtp } = await getIntegrations()
  if (!smtp.host || !smtp.from || !smtp.hasPassword) throw notConfigured()
  const pass = await integrationSecret('smtp', 'password')
  if (!pass) throw notConfigured('SMTP 密码无法解密：请检查 MODEL_SECRET')
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.user ? { user: smtp.user, pass } : undefined,
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  })
}

export async function verifySmtp() {
  const transport = await smtpTransport()
  await transport.verify()
  return { ok: true, host: (await getIntegrations()).smtp.host }
}

function reportHtml(report) {
  const rows = Object.entries(report.kpis ?? {})
    .map(([k, v]) => `<tr><td style="padding:6px 10px;border:1px solid #ddd">${escapeHtml(k)}</td><td style="padding:6px 10px;border:1px solid #ddd;font-weight:700">${escapeHtml(v)}</td></tr>`)
    .join('')
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body style="font-family:-apple-system,'Segoe UI',sans-serif;color:#222;line-height:1.7;max-width:640px;margin:0 auto;padding:24px">
  <h1 style="font-size:20px;margin:0 0 4px">WYX.SPACE 周报</h1>
  <p style="color:#777;margin:0 0 16px">${escapeHtml(report.generatedAt)} · ${escapeHtml(report.note ?? '')}</p>
  <table style="border-collapse:collapse;margin-bottom:16px">${rows}</table>
  <pre style="white-space:pre-wrap;background:#f6f6f3;padding:16px;border-radius:8px;font-family:inherit">${escapeHtml(report.text)}</pre>
  <p style="color:#999;font-size:12px">本邮件由后台「AI 周报 → 发送邮件」发出。</p>
</body></html>`
}

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** 通用发信：邮箱验证码等短邮件复用同一 SMTP 配置。 */
export async function sendMail({ to, subject, text, html }) {
  const cfg = await getIntegrations()
  if (!to) throw Object.assign(new Error('缺少收件人'), { status: 422, code: 'EMAIL_REQUIRED' })
  const transport = await smtpTransport()
  return transport.sendMail({ from: cfg.smtp.from, to, subject, text, html: html ?? `<pre>${escapeHtml(text)}</pre>` })
}

export async function sendReportEmail({ to, report }) {
  const cfg = await getIntegrations()
  const recipients = String(to || cfg.smtp.to || '').trim()
  if (!recipients) throw Object.assign(new Error('请填写收件人邮箱'), { status: 422, code: 'EMAIL_REQUIRED' })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipients)) {
    throw Object.assign(new Error('收件人邮箱格式不正确'), { status: 422, code: 'INVALID_EMAIL' })
  }
  const transport = await smtpTransport()
  const subject = `WYX.SPACE 周报 · ${new Date(report.generatedAt).toISOString().slice(0, 10)}`
  const info = await transport.sendMail({
    from: cfg.smtp.from,
    to: recipients,
    subject,
    text: `${report.text}\n\n--\nWYX.SPACE 后台周报`,
    html: reportHtml(report),
  })
  return { ok: true, to: recipients, messageId: info.messageId ?? null, accepted: info.accepted ?? [] }
}

export { escapeHtml }