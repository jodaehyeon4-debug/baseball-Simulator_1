// 판정 테스트 표(data/tests/*.json)를 엔진에 그대로 돌려 보는 테스트
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runCase } from '../src/table.js';

const dir = new URL('../data/tests/', import.meta.url);

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const table = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
  for (const c of table.cases) {
    test(`${c.id} ${c.title} [${c.rule}]`, () => {
      const r = runCase(c);
      assert.ok(r.ok, r.problems.join('\n'));
    });
  }
}
