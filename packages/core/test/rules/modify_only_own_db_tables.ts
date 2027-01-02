import {expect} from "chai";
import {Issue, Registry} from "../../src";
import {ModifyOnlyOwnDBTables, ModifyOnlyOwnDBTablesConf} from "../../src/rules";
import {testRule} from "./_utils";
import {MemoryFile} from "../../src/files/memory_file";

async function findIssues(abap: string): Promise<readonly Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap));
  await reg.parseAsync();
  const rule = new ModifyOnlyOwnDBTables();
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

describe("Rule: mix modify_only_own_db_tabes", () => {
  it("call transaction", async () => {
    const abap = "CALL TRANSACTION 'ZFOO' WITH AUTHORITY-CHECK.";
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("parser error", async () => {
    const abap = "sdfds";
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("delete own, ok", async () => {
    const abap = "DELETE FROM zbar WHERE moo = @bar.";
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("delete own, err", async () => {
    const abap = `
FORM sdffsd.
  DATA bar TYPE i.
  DELETE FROM bar WHERE moo = @bar.
ENDFORM.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
  });

  it("modify screen", async () => {
    const abap = "MODIFY SCREEN FROM line.";
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("insert dynamic", async () => {
    const abap = "INSERT (lv_tab) FROM @lv_data.";
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
  });

  it("modify internal, ok", async () => {
    const abap = `
FORM foo.
  DATA foo TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA row LIKE LINE OF foo.
  MODIFY foo FROM row.
ENDFORM.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });
});

const dontReportDynamic = new ModifyOnlyOwnDBTablesConf();
dontReportDynamic.reportDynamic = false;

// the value of the dynamic name is known, the result does not depend on reportDynamic
const known = [
  {abap: "DELETE FROM ('T000') WHERE mandt = '000'.", cnt: 1},
  {abap: "DELETE FROM (`T000`) WHERE mandt = '000'.", cnt: 1},
  {abap: "DELETE FROM ('t000') WHERE mandt = '000'.", cnt: 1},
  {abap: "UPDATE ('T000') SET mtext = 'foo'.", cnt: 1},
  {abap: "INSERT ('T000') FROM @ls_data.", cnt: 1},
  {abap: "MODIFY ('T000') FROM @ls_data.", cnt: 1},
  {abap: "DELETE FROM ('ZTAB') WHERE field = 'A'.", cnt: 0},
  {abap: "DELETE FROM (`ztab`) WHERE field = 'A'.", cnt: 0},
  {abap: "MODIFY ('ZTAB') FROM @ls_data.", cnt: 0},
  {abap: `CONSTANTS lc_foreign TYPE string VALUE 'T000'.
DELETE FROM (lc_foreign) WHERE mandt = '000'.`, cnt: 1},
  {abap: `CONSTANTS lc_own TYPE string VALUE 'ZTAB'.
DELETE FROM (lc_own) WHERE field = 'A'.`, cnt: 0},
  {abap: `INTERFACE lif_names.
  CONSTANTS foreign TYPE string VALUE 'T000'.
  CONSTANTS own TYPE string VALUE 'ZTAB'.
ENDINTERFACE.
DELETE FROM (lif_names=>foreign) WHERE mandt = '000'.
DELETE FROM (lif_names=>own) WHERE field = 'A'.`, cnt: 1},
];

// the value is not known, reported with reportDynamic only
const unknown = [
  "INSERT (lv_tab) FROM @lv_data.",
  `DATA lv_tab TYPE string VALUE 'ZTAB'.
DELETE FROM (lv_tab) WHERE field = 'A'.`,
  `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA own TYPE string VALUE 'ZTAB' READ-ONLY.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DELETE FROM (lcl=>own) WHERE field = 'A'.`,
  `FORM foo USING VALUE(iv_tab) TYPE string.
  DELETE FROM (iv_tab) WHERE field = 'A'.
ENDFORM.`,
  "DELETE FROM ('ZTAB AS foo') WHERE field = 'A'.",
];

testRule([...known, ...unknown.map(abap => ({abap, cnt: 1}))], ModifyOnlyOwnDBTables);

const tests2 = [
  {abap: `FORM foo.
  DATA bar TYPE i.
  DELETE FROM bar WHERE moo = @bar.
ENDFORM.`, cnt: 1},
  {abap: "INSERT (lv_tab) FROM @lv_data.", cnt: 0},
];

testRule([...tests2, ...known, ...unknown.map(abap => ({abap, cnt: 0}))], ModifyOnlyOwnDBTables, dontReportDynamic);
