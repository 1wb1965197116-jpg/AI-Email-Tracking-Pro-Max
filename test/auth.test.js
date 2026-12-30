'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const create=require('../auth');
test('accepts mixed case and surrounding submitted whitespace',()=>{const auth=create('owner','example-password-12345');assert.equal(auth('  Owner  ','  example-password-12345  '),true)});
test('rejects wrong usernames and case-changed passwords',()=>{const auth=create('owner','example-password-12345');assert.equal(auth('other','example-password-12345'),false);assert.equal(auth('owner','Example-password-12345'),false)});
test('configured password is not trimmed',()=>{const auth=create('Admin','  example-password-12345  ');assert.equal(auth('ADMIN','  example-password-12345  '),false)});
test('configured custom username is case insensitive',()=>{const auth=create('MyAdmin','example-password-12345');assert.equal(auth(' myadmin ','example-password-12345'),true)});
