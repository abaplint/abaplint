import {PreferLengthKeyword} from "../../src/rules";
import {testRule} from "./_utils";

const tests = [
  {abap: "parser error", cnt: 0},
  {abap: "DATA: met TYPE c LENGTH 1.", cnt: 0},
  {abap: "DATA: met TYPE string.", cnt: 0},
  {abap: "TYPES: ty TYPE c LENGTH 10.", cnt: 0},
  {abap: "CONSTANTS: lc TYPE c LENGTH 4 VALUE 'test'.", cnt: 0},
  {abap: "DATA: met(1) TYPE c.", cnt: 1},
  {abap: "TYPES: ty(10) TYPE c.", cnt: 1},
  {abap: "CONSTANTS: lc(4) TYPE c VALUE 'test'.", cnt: 1},
  {abap: "STATICS: lv(2) TYPE n.", cnt: 1},
  {abap: "PARAMETERS: p(10) TYPE c.", cnt: 1},
  {abap: "FORM foo USING p(10) TYPE c.\nENDFORM.", cnt: 0},
];

testRule(tests, PreferLengthKeyword);
