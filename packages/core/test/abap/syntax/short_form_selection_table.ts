import {expect} from "chai";
import {Release} from "../../../src/version";
import {ManyParentheses, PreferIsNot} from "../../../src/rules";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {runProgram} from "./_syntax_utils";

const definitions = `
DATA gv_num TYPE i.
DATA gv_flag TYPE c LENGTH 1.
DATA gv_name TYPE c LENGTH 30.
DATA gt_range TYPE RANGE OF i.
SELECT-OPTIONS s_num FOR gv_num.
SELECT-OPTIONS s_dyn FOR (gv_name).
PARAMETERS p_flag AS CHECKBOX.
`;

function run(abap: string): string[] {
  return runProgram(definitions + abap, [], Release.v758).map(i => i.getMessage());
}

describe("syntax, short form of IN with a selection table", () => {

  const ok = [
    "IF s_num.\nENDIF.",
    "IF NOT s_num.\nENDIF.",
    "IF NOT NOT s_num.\nENDIF.",
    "IF s_num AND gv_num > 2.\nENDIF.",
    "IF gv_num = 1 AND NOT s_num.\nENDIF.",
    "IF NOT ( s_num OR gv_num = 1 ).\nENDIF.",
    "IF gv_num = 2.\nELSEIF s_num.\nENDIF.",
    "IF gv_num = 1 EQUIV s_num.\nENDIF.",
    "WHILE NOT s_num.\nENDWHILE.",
    "WHILE ( s_num ) VARY gv_num FROM sy-index NEXT sy-tabix.\nENDWHILE.",
    "ASSERT s_num.",
    "ASSERT ID zfoo CONDITION s_num.",
    "CHECK s_num.",
    "CHECK NOT s_num.",
    "CHECK s_num AND gv_num > 2.",
    "CHECK SELECT-OPTIONS.",
    "WAIT FOR ASYNCHRONOUS TASKS UNTIL s_num.",
    "WAIT FOR ASYNCHRONOUS TASKS UNTIL s_num UP TO 1 SECONDS.",
    "SELECT-OPTIONS s-num FOR gv_num.\nIF s-num.\nENDIF.",
    "DATA(res) = xsdbool( s_num ).",
    "DATA(res) = xsdbool( NOT s_num ).",
    "DATA(res) = boolc( s_num ).",
    "DATA(res) = boolx( bit = 1 bool = s_num ).",
    "DATA(res) = COND i( WHEN ( s_num ) THEN 1 ELSE 2 ).",
    "DATA(res) = COND i( WHEN NOT s_num AND gv_num = 2 THEN 1 ELSE 2 ).",
    "DATA(res) = REDUCE i( INIT x = 0 FOR i = 1 UNTIL ( s_num ) NEXT x = x + 1 ).",
    "FORM f.\n  IF s_num.\n  ENDIF.\nENDFORM.",
  ];
  for (const abap of ok) {
    it("ok, " + abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const noSelectionTable: [string, string][] = [
    ["IF gv_flag.\nENDIF.", "gv_flag"],
    ["IF NOT ( gv_flag ).\nENDIF.", "gv_flag"],
    ["IF gv_num = 1 AND gv_flag.\nENDIF.", "gv_flag"],
    ["IF gt_range.\nENDIF.", "gt_range"],
    ["RANGES r FOR gv_num.\nIF r.\nENDIF.", "r"],
    ["IF s_num[].\nENDIF.", "s_num[]"],
    ["IF s_num-low.\nENDIF.", "s_num-low"],
    ["IF s_dyn.\nENDIF.", "s_dyn"],
    ["IF p_flag.\nENDIF.", "p_flag"],
    ["IF sy-subrc.\nENDIF.", "sy-subrc"],
    ["CHECK gv_flag.", "gv_flag"],
    ["CHECK gt_range.", "gt_range"],
    ["CHECK s_num[].", "s_num[]"],
    ["WHILE gv_flag.\nENDWHILE.", "gv_flag"],
    ["ASSERT gv_flag.", "gv_flag"],
    ["DATA(res) = xsdbool( gv_flag ).", "gv_flag"],
    ["DATA(res) = COND i( WHEN gv_flag THEN 1 ).", "gv_flag"],
    ["FORM f.\n  DATA s_num TYPE i.\n  IF s_num.\n  ENDIF.\nENDFORM.", "s_num"],
  ];
  for (const [abap, name] of noSelectionTable) {
    it("error, " + abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([
        `"${name}" is not a condition, only a selection table declared with SELECT-OPTIONS FOR a data object can stand alone`]);
    });
  }

  for (const abap of ["IF unknown.\nENDIF.", "CHECK unknown."]) {
    it("not found, " + abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([`"unknown" not found, Compare`]);
    });
  }

  const followed = [
    "IF s_num EQUIV gv_num = 1.\nENDIF.",
    "WHILE s_num VARY gv_num FROM sy-index NEXT sy-tabix.\nENDWHILE.",
    "DATA(res) = COND i( WHEN s_num THEN 1 ELSE 2 ).",
    "DATA(res) = COND i( WHEN gv_num = 2 AND s_num THEN 1 ELSE 2 ).",
    "DATA(res) = REDUCE i( INIT x = 0 FOR i = 1 UNTIL s_num NEXT x = x + 1 ).",
    "DATA(res) = boolx( bool = s_num bit = 1 ).",
  ];
  for (const abap of followed) {
    it("error, followed by an addition, " + abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([
        `Selection table "s_num" as a condition can only be followed by AND, OR or a closing parenthesis`]);
    });
  }

  describe("newest release, a data object can stand alone", () => {
    const types = `
TYPES: BEGIN OF ty, flag TYPE c LENGTH 1, END OF ty.
DATA ls_data TYPE ty.
`;
    const newest = (abap: string) => runProgram(definitions + types + abap, [], Release.Newest).map(i => i.getMessage());

    for (const abap of ["IF gv_flag.\nENDIF.", "IF NOT gv_flag.\nENDIF.", "IF ls_data-flag.\nENDIF.", "CHECK gv_flag."]) {
      it("ok, " + abap.replace(/\n/g, " "), () => {
        expect(newest(abap)).to.deep.equal([]);
      });
    }

    it("unknown component", () => {
      expect(newest("IF ls_data-foo.\nENDIF.")).to.deep.equal([`Component "foo" not found in structure`]);
    });

    it("unknown variable", () => {
      expect(newest("IF unknown.\nENDIF.")).to.deep.equal([`"unknown" not found, Compare`]);
    });
  });

  it("old release", () => {
    expect(runProgram(definitions + "IF NOT s_num.\nENDIF.", [], Release.v702)).to.deep.equal([]);
  });

  it("rules, NOT and the parentheses are kept", () => {
    const abap = definitions + "IF NOT s_num.\nENDIF.\nDATA(res) = COND i( WHEN ( s_num ) THEN 1 ELSE 2 ).";
    const file = new MemoryFile("zfoobar.prog.abap", abap);
    const reg = new Registry().addFile(file).parse();
    for (const rule of [new ManyParentheses(), new PreferIsNot()]) {
      expect(rule.initialize(reg).run(reg.getFirstObject()!)).to.deep.equal([]);
    }
  });

});
