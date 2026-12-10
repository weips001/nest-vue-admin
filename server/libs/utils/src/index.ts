import { Request } from 'express';
import IP2Region from 'ip2region';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';

export function generateUUid(): string {
  return uuidv4().replaceAll('-', '');
}

export function generateRedisKey(...keys: string[]): string {
  return keys.join(':');
}

export function getRelativePath(pathStr: string): string {
  // 1. 规范化路径（处理跨平台分隔符和冗余符号）
  const normalized = path.normalize(pathStr);

  // 2. 统一替换为 Unix 风格斜杠（兼容 Windows）
  const unixPath = normalized.replace(/\\/g, '/');

  // 3. 去除开头和结尾的斜杠，合并中间重复斜杠
  return unixPath
    .replace(/^\/+/, '') // 去除开头的斜杠
    .replace(/\/+$/, '') // 去除结尾的斜杠
    .replace(/\/+/g, '/'); // 合并中间的多个斜杠
}

export function getRequestIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const forwardedIp = Array.isArray(forwarded) ? forwarded[0] : forwarded;

  const ip = forwardedIp || req.socket.remoteAddress || req.ip || '';

  if (ip.includes('::ffff:')) {
    return ip.split('::ffff:')[1];
  }

  return ip;
}

let ipSearcher: IP2Region | null = null;

function getIpSearcher() {
  if (!ipSearcher) {
    ipSearcher = new IP2Region();
  }
  return ipSearcher;
}

export function getIpLocation(ip: string): string {
  if (
    !ip ||
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip.startsWith('192.168.') ||
    ip.startsWith('10.')
  ) {
    return '本地网络';
  }

  try {
    const searcher = getIpSearcher();
    const result = searcher.search(ip);
    if (result) {
      const { province, city } = result;
      if (city && city !== '0') {
        return city;
      }
      if (province && province !== '0') {
        return province;
      }
    }
    return '未知';
  } catch {
    return '未知';
  }
}

/** 需要脱敏的字段名（不区分大小写匹配） */
const SENSITIVE_KEYS = new Set([
  'password',
  'oldpassword',
  'newpassword',
  'confirmpassword',
  'salt',
  'token',
  'secret',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'privatekey',
]);

/**
 * 递归脱敏对象中的敏感字段
 * 匹配到的字段值替换为 '***'，非敏感字段原样保留
 */
export function sanitize<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map((item) => sanitize(item)) as T;
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      result[key] = '***';
    } else if (typeof value === 'object' && value !== null) {
      result[key] = sanitize(value);
    } else {
      result[key] = value;
    }
  }
  return result as T;
}
