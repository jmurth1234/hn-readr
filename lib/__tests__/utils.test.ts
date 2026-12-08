import { describe, expect, test } from 'nsh/test';
/**
 * Unit tests for utility functions
 */

import { extractDomain, formatNumber, formatTimeAgo } from '../utils';

describe('formatTimeAgo', () => {
  test('should return "just now" for times less than 60 seconds ago', () => {
    const timestamp = Math.floor(Date.now() / 1000) - 30; // 30 seconds ago
    expect(formatTimeAgo(timestamp)).toBe('just now');
  });

  test('should return minutes for times less than 60 minutes ago', () => {
    const timestamp = Math.floor(Date.now() / 1000) - 5 * 60; // 5 minutes ago
    expect(formatTimeAgo(timestamp)).toBe('5m ago');

    const timestamp2 = Math.floor(Date.now() / 1000) - 45 * 60; // 45 minutes ago
    expect(formatTimeAgo(timestamp2)).toBe('45m ago');
  });

  test('should return hours for times less than 24 hours ago', () => {
    const timestamp = Math.floor(Date.now() / 1000) - 3 * 60 * 60; // 3 hours ago
    expect(formatTimeAgo(timestamp)).toBe('3h ago');

    const timestamp2 = Math.floor(Date.now() / 1000) - 12 * 60 * 60; // 12 hours ago
    expect(formatTimeAgo(timestamp2)).toBe('12h ago');
  });

  test('should return days for times less than 7 days ago', () => {
    const timestamp = Math.floor(Date.now() / 1000) - 2 * 24 * 60 * 60; // 2 days ago
    expect(formatTimeAgo(timestamp)).toBe('2d ago');

    const timestamp2 = Math.floor(Date.now() / 1000) - 5 * 24 * 60 * 60; // 5 days ago
    expect(formatTimeAgo(timestamp2)).toBe('5d ago');
  });

  test('should return weeks for times less than 52 weeks ago', () => {
    const timestamp = Math.floor(Date.now() / 1000) - 3 * 7 * 24 * 60 * 60; // 3 weeks ago
    expect(formatTimeAgo(timestamp)).toBe('3w ago');

    const timestamp2 = Math.floor(Date.now() / 1000) - 10 * 7 * 24 * 60 * 60; // 10 weeks ago
    expect(formatTimeAgo(timestamp2)).toBe('10w ago');
  });

  test('should return years for times more than 52 weeks ago', () => {
    const timestamp = Math.floor(Date.now() / 1000) - 365 * 24 * 60 * 60; // 1 year ago
    expect(formatTimeAgo(timestamp)).toBe('1y ago');

    const timestamp2 = Math.floor(Date.now() / 1000) - 2 * 365 * 24 * 60 * 60; // 2 years ago
    expect(formatTimeAgo(timestamp2)).toBe('2y ago');
  });

  test('should handle edge case of exactly 60 seconds', () => {
    const timestamp = Math.floor(Date.now() / 1000) - 60; // exactly 60 seconds ago
    expect(formatTimeAgo(timestamp)).toBe('1m ago');
  });
});

describe('extractDomain', () => {
  test('should extract domain from valid http URL', () => {
    expect(extractDomain('http://example.com')).toBe('example.com');
    expect(extractDomain('http://example.com/path')).toBe('example.com');
  });

  test('should extract domain from valid https URL', () => {
    expect(extractDomain('https://example.com')).toBe('example.com');
    expect(extractDomain('https://example.com/path/to/page')).toBe('example.com');
  });

  test('should remove www prefix', () => {
    expect(extractDomain('https://www.example.com')).toBe('example.com');
    expect(extractDomain('http://www.example.com/path')).toBe('example.com');
  });

  test('should handle subdomains', () => {
    expect(extractDomain('https://blog.example.com')).toBe('blog.example.com');
    expect(extractDomain('https://api.blog.example.com')).toBe('api.blog.example.com');
  });

  test('should handle URLs with ports', () => {
    expect(extractDomain('https://example.com:8080')).toBe('example.com');
    expect(extractDomain('http://localhost:3000')).toBe('localhost');
  });

  test('should handle URLs with query parameters and fragments', () => {
    expect(extractDomain('https://example.com/path?query=value')).toBe('example.com');
    expect(extractDomain('https://example.com/path#section')).toBe('example.com');
  });

  test('should return "unknown" for invalid URLs', () => {
    expect(extractDomain('not a url')).toBe('unknown');
    expect(extractDomain('')).toBe('unknown');
    expect(extractDomain('just-text')).toBe('unknown');
  });

  test('should handle edge cases', () => {
    expect(extractDomain('https://example.com/')).toBe('example.com');
    expect(extractDomain('https://example.com////path')).toBe('example.com');
  });
});

describe('formatNumber', () => {
  test('should return numbers less than 1000 as strings', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(1)).toBe('1');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(500)).toBe('500');
  });

  test('should format thousands with "k" abbreviation', () => {
    expect(formatNumber(1000)).toBe('1k');
    expect(formatNumber(1500)).toBe('1.5k');
    expect(formatNumber(2300)).toBe('2.3k');
    expect(formatNumber(5000)).toBe('5k');
    expect(formatNumber(15000)).toBe('15k');
    expect(formatNumber(999000)).toBe('999k');
  });

  test('should format millions with "M" abbreviation', () => {
    expect(formatNumber(1000000)).toBe('1M');
    expect(formatNumber(1500000)).toBe('1.5M');
    expect(formatNumber(2300000)).toBe('2.3M');
    expect(formatNumber(45000000)).toBe('45M');
    expect(formatNumber(999000000)).toBe('999M');
  });

  test('should format billions with "B" abbreviation', () => {
    expect(formatNumber(1000000000)).toBe('1B');
    expect(formatNumber(1500000000)).toBe('1.5B');
    expect(formatNumber(2300000000)).toBe('2.3B');
    expect(formatNumber(45000000000)).toBe('45B');
  });

  test('should handle edge cases', () => {
    expect(formatNumber(1001)).toBe('1k');
    expect(formatNumber(1099)).toBe('1k');
    expect(formatNumber(1100)).toBe('1.1k');
  });

  test('should round down decimals appropriately', () => {
    expect(formatNumber(1549)).toBe('1.5k'); // 549/1000 = 0.549, floor(5.49) = 5
    expect(formatNumber(1551)).toBe('1.5k'); // 551/1000 = 0.551, floor(5.51) = 5
    expect(formatNumber(1950)).toBe('1.9k');
  });
});
