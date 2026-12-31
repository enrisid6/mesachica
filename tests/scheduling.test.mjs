import assert from 'node:assert/strict';
import {test} from 'node:test';
import {argentinaTime,publicationTime,scheduleLabel} from '../src/scheduling.js';

test('Argentina midnight and year boundary',()=>{
  const iso=publicationTime('2026-12-31T23:30',0);
  assert.equal(iso,'2027-01-01T02:30:00.000Z');
  assert.equal(argentinaTime(iso),'2026-12-31T23:30');
  assert.equal(argentinaTime('2027-01-01T03:00:00Z'),'2027-01-01T00:00');
  assert.match(scheduleLabel(iso),/23:30/);
});
test('reject incomplete, nonexistent or expired dates',()=>{
  for(const value of ['',null,'2027-02-29T12:15','2027-05-08T24:00','no'])
    assert.throws(()=>publicationTime(value,0));
  assert.throws(()=>publicationTime('2027-01-01T10:00',Date.parse('2027-01-01T13:00:00Z')));
  assert.equal(publicationTime('2028-02-29T10:00',0),'2028-02-29T13:00:00.000Z');
});
