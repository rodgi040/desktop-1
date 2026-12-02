import { describe, it, expect, afterEach, vi } from 'vitest';
import { BrowserPool } from '../../../src/main/sessions/BrowserPool';

describe('BrowserPool — agent profile partitions (OP#3545)', () => {
  const pools: BrowserPool[] = [];
  afterEach(() => {
    for (const p of pools.splice(0)) p.destroyAll();
  });

  it('asks the resolver per session and announces each partition session', () => {
    const pool = new BrowserPool(3);
    pools.push(pool);
    const resolver = vi.fn((id: string) =>
      id === 'a' ? 'persist:bu-profile-james' : 'persist:bu-profile-research',
    );
    const onPartition = vi.fn();
    pool.setPartitionResolver(resolver);
    pool.setOnPartitionSession(onPartition);

    pool.create('a');
    pool.create('b');

    expect(resolver).toHaveBeenCalledWith('a');
    expect(resolver).toHaveBeenCalledWith('b');
    expect(onPartition.mock.calls.map((c) => c[0])).toEqual([
      'persist:bu-profile-james',
      'persist:bu-profile-research',
    ]);
  });

  it('keeps upstream behaviour without a resolver or when it returns null', () => {
    const pool = new BrowserPool(3);
    pools.push(pool);
    const onPartition = vi.fn();
    pool.setOnPartitionSession(onPartition);
    expect(pool.create('a')).not.toBeNull();

    pool.setPartitionResolver(() => null);
    expect(pool.create('b')).not.toBeNull();
    expect(onPartition).not.toHaveBeenCalled();
  });
});
