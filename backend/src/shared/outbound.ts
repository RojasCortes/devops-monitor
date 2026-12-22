import { Injectable } from '@nestjs/common'
import { lookup as dnsLookup } from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net, { BlockList, type LookupFunction } from 'node:net'
import type { CheckError } from '../generated/prisma/enums.js'
import { Settings } from '../settings.js'

export class OutboundError extends Error {
  constructor(readonly code: Exclude<CheckError, 'STATUS'>) {
    super(code)
  }
}

// Loopback, private, link-local (which includes the metadata service of cloud servers) and other
// addresses that are not on the public internet.
const internal = new BlockList()
for (const range of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24',
  '192.0.2.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
]) {
  const [address, prefix] = range.split('/')
  internal.addSubnet(address, Number(prefix), 'ipv4')
}
for (const range of ['::/128', '::1/128', '64:ff9b::/96', '64:ff9b:1::/48', '100::/64', '2002::/16', 'fc00::/7', 'fe80::/10', 'ff00::/8']) {
  const [address, prefix] = range.split('/')
  internal.addSubnet(address, Number(prefix), 'ipv6')
}
const isInternal = (address: string) => internal.check(address, net.isIPv6(address) ? 'ipv6' : 'ipv4')

// Looking at the address in use, not at the name, also stops names that resolve to something else later.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '')
    if (addresses.some(({ address }) => isInternal(address))) return callback(new OutboundError('BLOCKED'), '')
    if (options.all) callback(null, addresses)
    else callback(null, addresses[0].address, addresses[0].family)
  })
}

type Request = {
  url: string
  timeoutMs: number
  /** Sent as JSON in a POST. Without it the request is a GET. */
  json?: unknown
}

/**
 * Every connection to an address that a person typed. Refuses internal addresses unless the settings
 * allow them, so the server cannot be used to reach what is behind its firewall.
 */
@Injectable()
export class Outbound {
  constructor(private readonly settings: Settings) {}

  /** Resolves with the status and the time until the headers arrived. Redirects are not followed. */
  request({ url, timeoutMs, json }: Request): Promise<{ statusCode: number; responseMs: number }> {
    const target = new URL(url)
    const body = json === undefined ? undefined : JSON.stringify(json)
    return this.connect<{ statusCode: number }>(target, timeoutMs, (lookup, done, failed) => {
      const request = (target.protocol === 'https:' ? https : http).request(target, {
        method: body ? 'POST' : 'GET',
        // A new connection each time: a reused one would hide that nobody can connect any more.
        agent: false,
        lookup,
        headers: { 'User-Agent': 'DevOps-Monitor/1.0', ...(body && { 'Content-Type': 'application/json' }) },
      })
      request.on('error', failed)
      request.on('response', (response) => {
        done({ statusCode: response.statusCode! })
        response.on('error', () => {})
        response.destroy()
      })
      request.end(body)
      return request
    })
  }

  /** Resolves once the port accepts a connection. */
  tcp(url: string, timeoutMs: number): Promise<{ responseMs: number }> {
    const target = new URL(url)
    return this.connect(target, timeoutMs, (lookup, done, failed) => {
      const socket = net.connect({ host: hostOf(target), port: Number(target.port), lookup })
      socket.on('error', failed)
      socket.on('connect', () => {
        done({})
        socket.destroy()
      })
      return socket
    })
  }

  private connect<T extends object>(
    target: URL,
    timeoutMs: number,
    open: (
      lookup: LookupFunction | undefined,
      done: (result: T) => void,
      failed: (error: Error) => void,
    ) => { destroy: () => unknown },
  ): Promise<T & { responseMs: number }> {
    const anywhere = this.settings.allowPrivateTargets || this.isDemoTarget(target)
    const host = hostOf(target)
    // Addresses written as numbers skip the lookup.
    if (!anywhere && net.isIP(host) && isInternal(host)) return Promise.reject(new OutboundError('BLOCKED'))

    return new Promise((resolve, reject) => {
      const start = performance.now()
      const timer = setTimeout(() => {
        reject(new OutboundError('TIMEOUT'))
        connection.destroy()
      }, timeoutMs)
      const connection = open(
        anywhere ? undefined : publicLookup,
        (result) => {
          clearTimeout(timer)
          resolve({ ...result, responseMs: Math.round(performance.now() - start) })
        },
        (error) => {
          clearTimeout(timer)
          reject(new OutboundError(reasonOf(error)))
        },
      )
    })
  }

  /** The simulated services of the demo, which this same server answers. */
  private isDemoTarget({ protocol, host, pathname }: URL) {
    return (
      this.settings.demo.enabled &&
      protocol === 'http:' &&
      host === `localhost:${this.settings.port}` &&
      pathname.startsWith('/api/demo/')
    )
  }
}

/** The host as a name or a plain address. */
function hostOf({ protocol, hostname }: URL) {
  // Only web addresses have forms such as 2130706433 already turned into 127.0.0.1.
  const asWeb = protocol === 'tcp:' && URL.canParse(`http://${hostname}`) ? new URL(`http://${hostname}`).hostname : hostname
  return asWeb.replace(/^\[|\]$/g, '')
}

function reasonOf(error: Error): OutboundError['code'] {
  if (error instanceof OutboundError) return error.code
  const code = (error as NodeJS.ErrnoException).code ?? ''
  if (code === 'ETIMEDOUT') return 'TIMEOUT'
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'ENODATA') return 'DNS'
  if (/TLS|SSL|CERT|EPROTO|SIGNATURE/.test(code)) return 'TLS'
  return 'CONNECTION'
}
