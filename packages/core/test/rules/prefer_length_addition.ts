import {expect} from "chai";
import {PreferLengthAddition} from "../../src/rules";
import {testRule, testRuleFix, testRuleFixCount} from "./_utils";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";

const tests = [
  // Reported cases
  {abap: "DATA met(1) TYPE c.", cnt: 1, fix: true},
  {abap: "DATA: met(1) TYPE c.", cnt: 1, fix: true},
  {abap: "DATA met(10).", cnt: 1, fix: true},
  {abap: "DATA met(5) TYPE p DECIMALS 2.", cnt: 1, fix: true},
  {abap: "DATA met(4) TYPE n VALUE '0001'.", cnt: 1, fix: true},
  {abap: "DATA met(lc_len) TYPE c.", cnt: 1, fix: true},
  {abap: "CLASS-DATA mv_met(2) TYPE x.", cnt: 1, fix: true},
  {abap: "CONSTANTS lc_met(1) TYPE c VALUE 'X'.", cnt: 1, fix: true},
  {abap: "CONSTANTS lc_met(3) VALUE 'ABC'.", cnt: 1, fix: true},
  {abap: "STATICS lv_met(8) TYPE c.", cnt: 1, fix: true},
  {abap: "TYPES ty_met(10) TYPE c.", cnt: 1, fix: true},
  {abap: "TYPES ty_met(10).", cnt: 1, fix: true},
  {abap: "PARAMETERS p_met(10) TYPE c.", cnt: 1, fix: true},
  {abap: "PARAMETERS p_met(10).", cnt: 1, fix: true},
  {
    abap: `DATA: BEGIN OF ls_foo,
             met(1) TYPE c,
             bar TYPE c LENGTH 2,
             baz(3) TYPE n,
           END OF ls_foo.`,
    cnt: 2,
    fix: true,
  },
  {
    abap: `TYPES: BEGIN OF ty_foo,
             met(1) TYPE c,
             bar TYPE c LENGTH 2,
           END OF ty_foo.`,
    cnt: 1,
    fix: true,
  },
  // No quickfix when LENGTH already specified or LIKE used
  {abap: "DATA met(1) TYPE c LENGTH 1.", cnt: 1, fix: false},
  {abap: "PARAMETERS p_met(10) LIKE sy-uname.", cnt: 1, fix: false},

  // Not reported cases
  {abap: "DATA met TYPE c LENGTH 1.", cnt: 0},
  {abap: "DATA: met TYPE c LENGTH 1.", cnt: 0},
  {abap: "DATA met TYPE c LENGTH lc_len.", cnt: 0},
  {abap: "DATA met TYPE p LENGTH 5 DECIMALS 2.", cnt: 0},
  {abap: "CLASS-DATA mv_met TYPE x LENGTH 2.", cnt: 0},
  {abap: "CONSTANTS lc_met TYPE c LENGTH 1 VALUE 'X'.", cnt: 0},
  {abap: "STATICS lv_met TYPE c LENGTH 8.", cnt: 0},
  {abap: "TYPES ty_met TYPE c LENGTH 10.", cnt: 0},
  {abap: "PARAMETERS p_met TYPE c LENGTH 10.", cnt: 0},
  {abap: "DATA lv_int TYPE i.", cnt: 0},
  // Substring offset/length access is NOT a declaration length specification
  {abap: "lv_a = lv_b(5).", cnt: 0},
  {abap: "lv_a = lv_b+2(5).", cnt: 0},
  {abap: "lv_a(1) = 'X'.", cnt: 0},
  // Unnamed filler field inside DATA BEGIN OF cannot use LENGTH
  {
    abap: `DATA: BEGIN OF ls_unnamed,
             foo TYPE c LENGTH 10,
             (10),
             bar TYPE c LENGTH 10,
           END OF ls_unnamed.`,
    cnt: 0,
  },
];

testRule(tests, PreferLengthAddition);

const fixTests = [
  {
    input: "DATA met(1) TYPE c.",
    output: "DATA met TYPE c LENGTH 1.",
  },
  {
    input: "DATA: met(1) TYPE c.",
    output: "DATA: met TYPE c LENGTH 1.",
  },
  {
    input: "DATA met(10).",
    output: "DATA met TYPE c LENGTH 10.",
  },
  {
    input: "DATA met(5) TYPE p DECIMALS 2.",
    output: "DATA met TYPE p LENGTH 5 DECIMALS 2.",
  },
  {
    input: "DATA met(4) TYPE n VALUE '0001'.",
    output: "DATA met TYPE n LENGTH 4 VALUE '0001'.",
  },
  {
    input: "DATA met(lc_len) TYPE c.",
    output: "DATA met TYPE c LENGTH lc_len.",
  },
  {
    input: "CLASS-DATA mv_met(2) TYPE x.",
    output: "CLASS-DATA mv_met TYPE x LENGTH 2.",
  },
  {
    input: "CONSTANTS lc_met(1) TYPE c VALUE 'X'.",
    output: "CONSTANTS lc_met TYPE c LENGTH 1 VALUE 'X'.",
  },
  {
    input: "CONSTANTS lc_met(3) VALUE 'ABC'.",
    output: "CONSTANTS lc_met TYPE c LENGTH 3 VALUE 'ABC'.",
  },
  {
    input: "STATICS lv_met(8) TYPE c.",
    output: "STATICS lv_met TYPE c LENGTH 8.",
  },
  {
    input: "TYPES ty_met(10) TYPE c.",
    output: "TYPES ty_met TYPE c LENGTH 10.",
  },
  {
    input: "TYPES ty_met(10).",
    output: "TYPES ty_met TYPE c LENGTH 10.",
  },
  {
    input: "PARAMETERS p_met(10) TYPE c.",
    output: "PARAMETERS p_met TYPE c LENGTH 10.",
  },
  {
    input: "PARAMETERS p_met(10).",
    output: "PARAMETERS p_met TYPE c LENGTH 10.",
  },
];

testRuleFix(fixTests, PreferLengthAddition);

describe("test prefer_length_addition details", () => {
  it("highlights the parenthesized length specification and reports clear message", () => {
    const abap = "DATA: met(1) TYPE c.";
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = new PreferLengthAddition().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(`Prefer LENGTH addition instead of "(1)"`);
    const highlighted = abap.substring(issues[0].getStart().getCol() - 1, issues[0].getEnd().getCol() - 1);
    expect(highlighted).to.equal("(1)");
  });

  it("fixes multiple chained declarations", () => {
    const input = `DATA: met(1) TYPE c,
      bar(10) TYPE n VALUE '1'.`;
    const expected = `DATA: met TYPE c LENGTH 1,
      bar TYPE n LENGTH 10 VALUE '1'.`;
    testRuleFixCount(input, expected, new PreferLengthAddition(), undefined, undefined, true, 2);
  });
});
