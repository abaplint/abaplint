import {expect} from "chai";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {Config} from "../../src/config";
import {DoubleColon} from "../../src/rules/double_colon";
import {testRule} from "./_utils";

const tests = [
  {abap: "data: : bar type c.", cnt: 1, fix: false},
  {abap: "DATA:: bar TYPE c.", cnt: 1},
  {abap: "DATA: : : bar TYPE c.", cnt: 2},
  {abap: "WRITE: 'a', : 'b'.", cnt: 1},
  {abap: "DATA: foo TYPE i. DATA: : bar TYPE i.", cnt: 1},
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS: : foo.
ENDCLASS.`, cnt: 1},
  {abap: "DATA: foo TYPE i, bar TYPE i.", cnt: 0},
  {abap: "DATA: BEGIN OF foo, bar TYPE i, END OF foo.", cnt: 0},
  {abap: "DATA foo TYPE i.", cnt: 0},
  {abap: "WRITE: 'a', 'b'. WRITE: 'c', 'd'.", cnt: 0},
  {abap: "WRITE: 'a: : b', 'c'.", cnt: 0},
  {abap: "\" data: : bar\nWRITE: 'a', 'b'.", cnt: 0},
  {abap: "DATA(lv) = |a: : b|. WRITE: 'a', 'b'.", cnt: 0},
  {abap: `EXEC SQL.
  SELECT :lv_a AS x, :lv_b AS y INTO :lv_c FROM dummy;
ENDEXEC.`, cnt: 0},
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_amdp_marker_hdb.
    CLASS-METHODS get_dummy FOR TABLE FUNCTION /test/abc.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_dummy BY DATABASE FUNCTION FOR HDB LANGUAGE SQLSCRIPT OPTIONS READ-ONLY.
    RETURN
      SELECT dummy FROM sys.dummy WHERE dummy = :var1 OR dummy = :var2;
  ENDMETHOD.
ENDCLASS.`, cnt: 0},
  {abap: `DEFINE mac.
  WRITE: 'a', 'b'.
END-OF-DEFINITION.`, cnt: 0},
  {abap: `DEFINE mac.
  WRITE: : 'a'.
END-OF-DEFINITION.`, cnt: 1},
  {abap: ":", cnt: 0},
  {abap: "::", cnt: 1},
  {abap: ":. WRITE: 'a', 'b'.", cnt: 0},
  {abap: "DATA: foo TYPE i. :", cnt: 0},
];

testRule(tests, DoubleColon);

describe("Rule: double_colon", () => {
  it("reports the extra colon", () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "data: : bar type c.")).parse();
    const issues = new DoubleColon().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getKey()).to.equal("double_colon");
    expect(issues[0].getStart().getRow()).to.equal(1);
    expect(issues[0].getStart().getCol()).to.equal(7);
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("enabled by default", () => {
    expect(Config.getDefault().getEnabledRules().map(rule => rule.getMetadata().key)).to.include("double_colon");
  });
});
