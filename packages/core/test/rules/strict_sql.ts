import {expect} from "chai";
import {Config, Issue, MemoryFile, Registry, Version} from "../../src";
import {StrictSQL} from "../../src/rules";
import {testRule, testRuleFixSingle} from "./_utils";

function testFix(input: string, expected: string, noIssuesAfter = true) {
  testRuleFixSingle(input, expected, new StrictSQL(), undefined, undefined, noIssuesAfter);
}

const tests = [
  {abap: "parser error", cnt: 0},
  {abap: "WRITE hello.", cnt: 0},
  {abap: `SELECT * FROM (iv_name) APPENDING TABLE @<lg_tab> WHERE (lv_where).`, cnt: 1},
  {abap: `SELECT * FROM (iv_name) WHERE (lv_where) APPENDING TABLE @<lg_tab>.`, cnt: 0},
  {abap: `SELECT SINGLE data_str FROM (c_tabname) INTO @rv_data WHERE type = @iv_type AND value = @iv_value.`, cnt: 1},
  {abap: `SELECT SINGLE data_str FROM (c_tabname) WHERE type = @iv_type AND value = @iv_value INTO @rv_data.`, cnt: 0},
  {abap: `SELECT * FROM (c_tabname) INTO TABLE @rt_content WHERE type = @iv_type ORDER BY PRIMARY KEY.`, cnt: 1},
  {abap: `SELECT * FROM (c_tabname) WHERE type = @iv_type ORDER BY PRIMARY KEY INTO TABLE @rt_content.`, cnt: 0},
  {abap: `SELECT field1, field2 FROM zfoo
    WHERE created_on IN @it_created_on
    ORDER BY mandt, created_on
    %_HINTS ORACLE 'INDEX(ZFOO~Y20)'
    INTO TABLE @lt_foo ##SUBRC_OK.`, cnt: 0},
  {abap: `SELECT field1, field2 FROM zfoo
    WHERE created_on IN @it_created_on
    ORDER BY mandt, created_on
    %_HINTS ORACLE 'INDEX(ZFOO~Y20)'
    INTO TABLE @lt_foo
    UP TO 100 ROWS ##SUBRC_OK.`, cnt: 0},
  {abap: `SELECT * FROM (lv_table) BYPASSING BUFFER ORDER BY PRIMARY KEY INTO CORRESPONDING FIELDS OF TABLE @lt_any.`, cnt: 1},
  {abap: `SELECT * FROM (lv_table) ORDER BY PRIMARY KEY INTO CORRESPONDING FIELDS OF TABLE @lt_any BYPASSING BUFFER.`, cnt: 0},
  {abap: `SELECT * FROM ztab BYPASSING BUFFER WHERE a = @lv_a INTO TABLE @lt_any.`, cnt: 1},
  {abap: `SELECT SINGLE * FROM ztab BYPASSING BUFFER WHERE a = @lv_a INTO @ls_any.`, cnt: 1},
  {abap: `SELECT * FROM ztab CONNECTION (lv_con) WHERE a = @lv_a INTO TABLE @lt_any.`, cnt: 1},
  {abap: `SELECT * FROM ztab WHERE a = @lv_a INTO TABLE @lt_any CONNECTION (lv_con).`, cnt: 0},
  {abap: `SELECT * FROM ztab BYPASSING BUFFER INTO TABLE @lt_any.`, cnt: 0},
  {abap: `SELECT * FROM ztab BYPASSING BUFFER INTO TABLE lt_any WHERE a = lv_a.`, cnt: 1},
];

testRule(tests, StrictSQL);

describe("Rule: strict_sql, quick fixes", () => {

  it("quick fix 1", async () => {
    const abap = `SELECT * FROM (iv_name) APPENDING TABLE @<lg_tab> WHERE (lv_where).`;
    const expected = `SELECT * FROM (iv_name)  WHERE (lv_where) APPENDING TABLE @<lg_tab>.`;
    testFix(abap, expected);
  });

  it("quick fix 2", async () => {
    const abap = `SELECT SINGLE data_str FROM (c_tabname) INTO @rv_data WHERE type = @iv_type AND value = @iv_value.`;
    const expected = `SELECT SINGLE data_str FROM (c_tabname)  WHERE type = @iv_type AND value = @iv_value INTO @rv_data.`;
    testFix(abap, expected);
  });

  it("quick fix 3", async () => {
    const abap = `SELECT * FROM (c_tabname) INTO TABLE @rt_content WHERE type = @iv_type ORDER BY PRIMARY KEY.`;
    const expected = `SELECT * FROM (c_tabname)  WHERE type = @iv_type ORDER BY PRIMARY KEY INTO TABLE @rt_content.`;
    testFix(abap, expected);
  });

  it("quick fix, BYPASSING BUFFER behind INTO", async () => {
    const abap = `SELECT * FROM (lv_table) BYPASSING BUFFER ORDER BY PRIMARY KEY INTO TABLE @lt_any.`;
    const expected = `SELECT * FROM (lv_table)  ORDER BY PRIMARY KEY INTO TABLE @lt_any BYPASSING BUFFER.`;
    testFix(abap, expected);
  });

});
function issuesAt(abap: string, version: Version): readonly Issue[] {
  const reg = new Registry(Config.getDefault(version)).addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
  return new StrictSQL().initialize(reg).run(reg.getFirstObject()!);
}

describe("Rule: strict_sql, below v750", () => {

  it("v740sp08, a dynamic table with INTO in front of WHERE", async () => {
    const abap = `SELECT SINGLE structure, paramtype FROM (lv_table) INTO (@lv_type, @lv_paramtype)
  WHERE funcname = @lv_function.`;
    const issues = issuesAt(abap, Version.v740sp08);
    expect(issues.map(i => i.getMessage())).to.deep.equal(["INTO/APPENDING must be last in strict SQL"]);
    expect(issues[0].getDefaultFix()).to.not.equal(undefined);
  });

  it("v740sp08, a dynamic field list and a dynamic condition", async () => {
    expect(issuesAt(`SELECT (lv_fields) FROM ztab INTO TABLE @lt_rows WHERE a = @lv_a.`, Version.v740sp08).length).to.equal(1);
    expect(issuesAt(`SELECT * FROM ztab INTO TABLE @lt_rows WHERE (lv_where).`, Version.v740sp08).length).to.equal(1);
  });

  it("v740sp08, a static SELECT and a dynamic CONNECTION only, not reported", async () => {
    expect(issuesAt(`SELECT * FROM ztab INTO TABLE @lt_rows WHERE a = @lv_a.`, Version.v740sp08).length).to.equal(0);
    expect(issuesAt(`SELECT * FROM ztab CONNECTION (lv_con) INTO TABLE @lt_rows WHERE a = @lv_a.`, Version.v740sp08).length).to.equal(0);
  });

  it("v740sp08, INTO already last, and BYPASSING BUFFER in front of a last INTO, not reported", async () => {
    expect(issuesAt(`SELECT * FROM (lv_table) WHERE a = @lv_a INTO TABLE @lt_rows.`, Version.v740sp08).length).to.equal(0);
    expect(issuesAt(`SELECT * FROM (lv_table) BYPASSING BUFFER WHERE a = @lv_a INTO TABLE @lt_rows.`, Version.v740sp08).length).to.equal(0);
  });

  it("v740sp05, INTO last is not possible, not reported", async () => {
    expect(issuesAt(`SELECT * FROM (lv_table) INTO TABLE @lt_rows WHERE a = @lv_a.`, Version.v740sp05).length).to.equal(0);
  });

});
