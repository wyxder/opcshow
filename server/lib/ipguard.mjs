/**
 * IP 白名单执行层。
 *
 * 后台保存的 ipGuard 之前只有 GET / PUT，没有请求入口执行；这里把它接到
 * server/index.mjs 的入口链，并且始终放行回环地址，避免配置失误后本机无法恢复。
 */
import { isIP } from 'node:net'
import { getStores } from './store.mjs'
import { clientIp } from './http.mjs'

const stripMapped = (ip) => String(ip ?? '').trim().replace(/^::ffff:/i, '')

function ipv4ToBigInt(ip) {
    if (isIP(ip) !== 4) return null
    return ip.split('.').reduce((big, part) => (big << 8n) + BigInt(Number(part)), 0n)
}

function expandIpv6(ip) {
    const raw = stripMapped(ip)
    if (isIP(raw) !== 6) return null
    const halves = raw.split('::')
    if (halves.length > 2) return null
    const left = halves[0] ? halves[0].split(':') : []
    const right = halves[1] ? halves[1].split(':') : []
    const fill = new Array(8 - left.length - right.length).fill('0')
    return [...left, ...fill, ...right].map((part) => part.padStart(4, '0')).join(':')
}

function ipv6ToBigInt(ip) {
    const expanded = expandIpv6(ip)
    if (!expanded) return null
    return expanded.split(':').reduce((big, part) => (big << 16n) + BigInt(parseInt(part, 16)), 0n)
}

export function ipToBigInt(ip) {
    const value = stripMapped(ip)
    return isIP(value) === 4 ? ipv4ToBigInt(value) : ipv6ToBigInt(value)
}

export function isIpRule(value) {
    const rule = String(value ?? '').trim()
    const [base, prefixText] = rule.split('/')
    const version = isIP(stripMapped(base))
    if (!version) return false
    if (prefixText === undefined) return true
    const prefix = Number(prefixText)
    return Number.isInteger(prefix) && prefix >= 0 && prefix <= (version === 4 ? 32 : 128)
}

export function ipInCidr(ip, rule) {
    if (!isIpRule(rule)) return false
    const [base, prefixText] = String(rule).trim().split('/')
    const target = ipToBigInt(ip)
    const network = ipToBigInt(base)
    if (target === null || network === null) return false
    const bits = isIP(stripMapped(base)) === 4 ? 32 : 128
    const prefix = prefixText === undefined ? bits : Number(prefixText)
    if (prefix === 0) return true
    const shift = BigInt(bits - prefix)
    return (target >> shift) === (network >> shift)
}

export function isLoopback(ip) {
    const value = stripMapped(ip)
    if (value === '::1') return true
    return /^127\./.test(value)
}

export async function evaluateIpGuard(req) {
    const { settings } = await getStores()
    const data = await settings.read()
    const guard = data.ipGuard
    if (!guard?.enabled) return { enabled: false, allowed: true, ip: clientIp(req), cidrs: [] }
    const ip = clientIp(req)
    const cidrs = Array.isArray(guard.cidrs) ? guard.cidrs.filter(isIpRule) : []
    if (isLoopback(ip)) return { enabled: true, allowed: true, ip, cidrs, loopback: true }
    return { enabled: true, allowed: cidrs.some((rule) => ipInCidr(ip, rule)), ip, cidrs }
}