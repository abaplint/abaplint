import {expect} from "chai";
import {Config, Issue, Registry, Version} from "../../src";
import {ObsoleteStatement} from "../../src/rules/obsolete_statement";
import {testRule, testRuleFix} from "./_utils";
import {MemoryFile} from "../../src/files/memory_file";

const tests = [
  {abap: "REFRESH lt_table.", cnt: 1, fix: true},
  {abap: "REFRESH foo FROM TABLE bar.", cnt: 1, fix: false},
  {abap: "COMPUTE foo = 2 + 2.", cnt: 1, fix: true},
  {abap: "COMPUTE EXACT foo = 2 + 2.", cnt: 1, fix: true},
  {abap: "ADD 42 TO foo.", cnt: 1, fix: true},
  {abap: "SUBTRACT 2 FROM foo.", cnt: 1, fix: true},
  {abap: "MULTIPLY lv_foo BY 2.", cnt: 1, fix: true},
  {abap: "DIVIDE lv_foo BY 2.", cnt: 1, fix: true},
  {abap: "MOVE 2 TO lv_foo.", cnt: 1, fix: true},
  {abap: "MOVE for ?TO bar.", cnt: 1, fix: true},
  {abap: "MOVE EXACT is_status-installed_release TO lv_number.", cnt: 0, fix: false},
  {abap: "MOVE: LS_TFACS-JAHR TO LS_CAL-JAHR, LS_TFACS-MON01 TO LS_CAL-MON01.", cnt: 1, fix: false},
  {abap: "IF foo IS REQUESTED.", cnt: 1, fix: true},
  {abap: "IF bar IS NOT REQUESTED.", cnt: 1, fix: true},
  {abap: "CLASS class DEFINITION LOAD.", cnt: 1, fix: true},
  {abap: "INTERFACE intf LOAD.", cnt: 1, fix: true},
  {abap: "CLEAR lt_table.", cnt: 0},
  {abap: "lv_foo = 2 + 2.", cnt: 0},
  {abap: "lv_foo = lv_foo - 1.", cnt: 0},
  {abap: "lv_foo = lv_foo * 2.", cnt: 0},
  {abap: "lv_foo = lv_foo / 2.", cnt: 0},
  {abap: "lv_foo = 2.", cnt: 0},
  {abap: "IF foo IS SUPPLIED.", cnt: 0},

  {abap: "REPLACE ALL OCCURENCES OF ` ` IN plain_text WITH ''.", cnt: 1},
  {abap: "REPLACE ALL OCCURRENCES OF ` ` IN plain_text WITH ''.", cnt: 0},

  {abap: "DATA tab LIKE foobar OCCURS 2.", cnt: 1, fix: false},
  {abap: "RANGES moo FOR foo-bar OCCURS 50.", cnt: 2, fix: false},
  {abap: "DESCRIBE TABLE tab OCCURS n1.", cnt: 1, fix: false},
  {abap: `DATA: BEGIN OF li_order OCCURS 0,
  foo TYPE i,
END OF li_order.`, cnt: 1, fix: false},

  {abap: "DATA tab TYPE STANDARD TABLE of foobar.", cnt: 0},
  {abap: "SET EXTENDED CHECK ON.", cnt: 1},
  {abap: "TYPE-POOLS bar.", cnt: 1, fix: true},
  {abap: "DATA tab TYPE STANDARD TABLE of string WITH HEADER LINE.", cnt: 1},
  {abap: "DATA tab TYPE STANDARD TABLE of string with header line.", cnt: 1},
  {abap: "FIELD-SYMBOLS <bar> STRUCTURE usr02 DEFAULT usr02.", cnt: 1},
  {abap: "PARAMETER foo TYPE c.", cnt: 1, fix: true},
  {abap: "PARAMETERS foo TYPE c.", cnt: 0, fix: false},
  {abap: "RANGES werks FOR sdfsdsd-werks.", cnt: 1, fix: true},
  {abap: "DATA foo TYPE RANGE OF bar.", cnt: 0},
  {abap: "COMMUNICATION ACCEPT ID c.", cnt: 1},
  {abap: "PACK s TO d.", cnt: 1},

  // select without into
  {abap: "SELECT SINGLE * FROM t000.", cnt: 1},
  {abap: "SELECT SINGLE * FROM t000 INTO bar.", cnt: 0},
  {abap: `SELECT COUNT(*) FROM tcdrp WHERE object = mv_object.`, cnt: 0},
  {abap: `SELECT COUNT( * ) FROM dm40l WHERE dmoid = mv_data_model AND as4local = mv_activation_state.`, cnt: 0},

  {abap: "FREE MEMORY.", cnt: 1},
  {abap: "FREE MEMORY ID bar.", cnt: 0},

  {abap: "EXIT.", cnt: 0},
  {abap: "EXIT FROM SQL.", cnt: 1, fix: false},
  {abap: "EXIT FROM STEP-LOOP.", cnt: 0},

  {abap: "SORT foo BY <fs>.", cnt: 1, fix: false},
  {abap: "SORT foo BY (bar).", cnt: 0, fix: false},

  {abap: `call transformation (lv_name)
    objects (lt_obj)
    source xml lv_xml
    result xml rv_res.`, cnt: 1},
  {abap: `call transformation (lv_name)
    parameters (lt_par)
    source xml lv_xml
    result xml rv_res.`, cnt: 0},

  {abap: "LOOP.", cnt: 1},
  {abap: "SORT.", cnt: 1},

  {abap: "INSERT zfoo CLIENT SPECIFIED.", cnt: 1},
  {abap: "FORM foo DEFINITION.", cnt: 1},
  {abap: "FORM foo IMPLEMENTATION. ENDFORM.", cnt: 1},
  {abap: "FIELD-GROUPS bar.", cnt: 1},
  {abap: "REPLACE '~' INTO <fs_ihttpnvp>-name WITH space.", cnt: 1},
  {abap: `DATA BEGIN OF COMMON PART zsdf.
CONSTANTS yes TYPE c LENGTH 1 VALUE 'X'.
DATA END OF COMMON PART zsdf.`, cnt: 1},
  {abap: "TRANSLATE lv_foo TO UPPER CASE.", cnt: 1, fix: true},
  {abap: "TRANSLATE lv_foo TO LOWER CASE.", cnt: 1, fix: true},
  {abap: "TRANSLATE lv_foo USING '/ '.", cnt: 1, fix: false},
];

testRule(tests, ObsoleteStatement);

async function findIssues(abap: string, version?: Version): Promise<readonly Issue[]> {
  const config = Config.getDefault(version);
  const reg = new Registry(config).addFile(new MemoryFile("zfoo.prog.abap", abap));
  await reg.parseAsync();
  const rule = new ObsoleteStatement();
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

describe("test obsolete_statements rule - versions", () => {
  it("statements no issues", async () => {
    const issue1 = await findIssues("FIND REGEX 'foo' IN 'bar'.", Version.v755);
    expect(issue1.length).to.equal(0);
    const issue2 = await findIssues("FIND PRCE 'foo' IN 'bar'.", Version.v755);
    expect(issue2.length).to.equal(0);

    const issue3 = await findIssues("REPLACE ALL OCCURRENCES OF REGEX 'foo' IN bar WITH 'test'.", Version.v755);
    expect(issue3.length).to.equal(0);
    const issue4 = await findIssues("REPLACE ALL OCCURRENCES OF PRCE 'foo' IN bar WITH 'test'.", Version.v755);
    expect(issue4.length).to.equal(0);
  });

  it("methods no issues", async () => {
    const issue1 = await findIssues("cl_abap_regex=>create_posix( foo ).", Version.v755);
    expect(issue1.length).to.equal(0);
    const issue2 = await findIssues("cl_abap_regex=>create_pcre( foo ).", Version.v755);
    expect(issue2.length).to.equal(0);
    const issue3 = await findIssues("cl_abap_matcher=>contains_posix( foo ).", Version.v755);
    expect(issue3.length).to.equal(0);
  });

  it("statements issues", async () => {
    const issue1 = await findIssues("FIND REGEX 'foo' IN 'bar'.", Version.v756);
    expect(issue1.length).to.equal(1);
    const issue2 = await findIssues("FIND PRCE 'foo' IN 'bar'.", Version.v756);
    expect(issue2.length).to.equal(0);
    const issue22 = await findIssues("FIND PCRE sibling_regex IN substring MATCH OFFSET DATA(end_off).", Version.v756);
    expect(issue22.length).to.equal(0);
    const issue23 = await findIssues("FIND PCRE regex IN substring MATCH OFFSET DATA(end_off).", Version.v756);
    expect(issue23.length).to.equal(0);

    const issue3 = await findIssues("REPLACE ALL OCCURRENCES OF REGEX 'foo' IN bar WITH 'test'.", Version.v756);
    expect(issue3.length).to.equal(1);
    const issue4 = await findIssues("REPLACE ALL OCCURRENCES OF PRCE 'foo' IN bar WITH 'test'.", Version.v756);
    expect(issue4.length).to.equal(0);
  });

  it("methods issues", async () => {
    const issue1 = await findIssues("cl_abap_regex=>create_posix( foo ).", Version.v756);
    expect(issue1.length).to.equal(1);
    const issue2 = await findIssues("cl_abap_regex=>create_pcre( foo ).", Version.v756);
    expect(issue2.length).to.equal(0);
    const issue3 = await findIssues("cl_abap_matcher=>contains_posix( foo ).", Version.v756);
    expect(issue3.length).to.equal(1);
  });
});

describe("test obsolete_statements rule - regex = of the built-in functions", () => {
  const regexIssues = async (abap: string, version: Version) =>
    (await findIssues(abap, version)).filter(i => i.getMessage().includes("pcre ="));

  it("replace( ) and matches( ) with regex =, v756", async () => {
    const issues = await regexIssues(`DATA(lv_digits) = replace( val = lv_val regex = \`[^0-9]\` with = \`\` occ = 0 ).
IF matches( val = lv_val regex = \`^[a-z]+$\` ).
ENDIF.`, Version.v756);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "regex = of replace( ) is POSIX, obsolete, use pcre =",
      "regex = of matches( ) is POSIX, obsolete, use pcre ="]);
  });

  it("nested in another call, count( ) and substring_after( )", async () => {
    const abap = `DATA(lv_n) = strlen( substring_after( val = lv_val regex = \`a+\` ) )
  + count( val = lv_val regex = \`b\` ).`;
    const issues = await regexIssues(abap, Version.v756);
    expect(issues.length).to.equal(2);
  });

  it("pcre =, sub =, below v756 and ##REGEX_POSIX, no issue", async () => {
    const pcre = `DATA(lv_digits) = replace( val = lv_val pcre = \`[^0-9]\` with = \`\` occ = 0 ).`;
    expect((await regexIssues(pcre, Version.v756)).length).to.equal(0);
    expect((await regexIssues(`DATA(lv_x) = replace( val = lv_val sub = \`a\` with = \`b\` ).`, Version.v756)).length).to.equal(0);
    const posix = `DATA(lv_digits) = replace( val = lv_val regex = \`[^0-9]\` with = \`\` occ = 0 ).`;
    expect((await regexIssues(posix, Version.v755)).length).to.equal(0);
    const pragma = `DATA(lv_digits) = replace( val = lv_val regex = \`[^0-9]\` with = \`\` occ = 0 ) ##REGEX_POSIX.`;
    expect((await regexIssues(pragma, Version.v756)).length).to.equal(0);
  });

  it("a method of an object with the name of a built-in function, no issue", async () => {
    expect((await regexIssues(`DATA(lv_x) = lo_obj->replace( val = lv_val regex = \`a\` ).`, Version.v756)).length).to.equal(0);
    expect((await regexIssues(`DATA(lv_x) = zcl_util=>matches( val = lv_val regex = \`a\` ).`, Version.v756)).length).to.equal(0);
  });
});

describe("test obsolete_statements rule - GET REFERENCE", () => {
  it("Cloud, issue", async () => {
    const issues = await findIssues("GET REFERENCE OF foo INTO bar.", Version.Cloud);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("GET REFERENCE is deprecated, use REF");
  });

  it("Cloud, REF no issue", async () => {
    const issues = await findIssues("bar = REF #( foo ).", Version.Cloud);
    expect(issues.length).to.equal(0);
  });

  it("on-premise, no issue", async () => {
    const issues = await findIssues("GET REFERENCE OF foo INTO bar.", Version.v758);
    expect(issues.length).to.equal(0);
  });

  it("702, no issue", async () => {
    const issues = await findIssues("GET REFERENCE OF foo INTO bar.", Version.v702);
    expect(issues.length).to.equal(0);
  });
});

describe("test obsolete_statements rule - offset and length", () => {
  it("obsolete field(*), field(+2), field+0", async () => {
    expect((await findIssues("WRITE foo(*).")).length).to.equal(1);
    expect((await findIssues("WRITE foo(+2).")).length).to.equal(1);
    expect((await findIssues("WRITE foo+0.")).length).to.equal(1);
    expect((await findIssues("WRITE foo+0(*).")).length).to.equal(1);
    expect((await findIssues("WRITE foo+0(+2).")).length).to.equal(1);
    expect((await findIssues("foo+0 = 'a'.")).length).to.equal(1);
    expect((await findIssues("foo(+2) = 'ab'.")).length).to.equal(1);
    expect((await findIssues("foo(*) = 'a'.")).length).to.equal(1);
  });

  it("valid offset/length and WRITE formatting, no issue", async () => {
    expect((await findIssues("WRITE foo+0(2).")).length).to.equal(0);
    expect((await findIssues("WRITE foo+2(*).")).length).to.equal(0);
    expect((await findIssues("WRITE foo+2(3).")).length).to.equal(0);
    expect((await findIssues("WRITE foo(2).")).length).to.equal(0);
    expect((await findIssues("WRITE foo+2.")).length).to.equal(0);
    expect((await findIssues("WRITE (10) foo.")).length).to.equal(0);
    expect((await findIssues("WRITE (*) foo.")).length).to.equal(0);
    expect((await findIssues("WRITE /5(10) foo.")).length).to.equal(0);
  });

  it("disabled via config, no issue", async () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "WRITE foo(*).\nWRITE foo(+2).\nWRITE foo+0."));
    await reg.parseAsync();
    const rule = new ObsoleteStatement();
    const conf = rule.getConfig();
    conf.offsetAndLength = false;
    rule.setConfig(conf);
    const issues = rule.initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(0);
  });
});

const fixes = [
  {input: "REFRESH foo.", output: "CLEAR foo."},
  {input: "COMPUTE foo = 2 + 3.", output: "foo = 2 + 3."},
  {input: "COMPUTE foo = bar = 2 + 3.", output: "foo = bar = 2 + 3."},
  {input: "COMPUTE EXACT foo = 2 + 3.", output: "foo = EXACT #( 2 + 3 )."},
  {input: "ADD 42 TO foo.", output: "foo = foo + 42."},
  {input: "SUBTRACT 42 FROM foo.", output: "foo = foo - 42."},
  {input: "MULTIPLY foo BY 42.", output: "foo = foo * 42."},
  {input: "DIVIDE foo BY 42.", output: "foo = foo / 42."},
  {input: "MOVE foo TO bar.", output: "bar = foo."},
  {input: "MOVE foo ?TO bar.", output: "bar ?= foo."},
  {input: "MOVE struc-foo TO struc1-struc2-bar.", output: "struc1-struc2-bar = struc-foo."},
  {input: "IF foo IS REQUESTED.", output: "IF foo IS SUPPLIED."},
  {input: "IF bar IS NOT REQUESTED.", output: "IF bar IS NOT SUPPLIED."},
  {input: "PARAMETER foo TYPE c.", output: "PARAMETERS foo TYPE c."},
  {input: "CLASS foo DEFINITION LOAD.", output: "CLASS foo DEFINITION."},
  {input: "INTERFACE foo LOAD.", output: "INTERFACE foo."},
  {input: "RANGES werks FOR sdfsdsd-werks.", output: "TYPES werks LIKE RANGE OF sdfsdsd-werks."},
  {input: "TYPE-POOLS bar.", output: ""},
  {input: "TRANSLATE lv_foo TO UPPER CASE.", output: "lv_foo = to_upper( lv_foo )."},
  {input: "TRANSLATE lv_foo TO LOWER CASE.", output: "lv_foo = to_lower( lv_foo )."},
  {input: "TRANSLATE ls_foo-bar TO UPPER CASE.", output: "ls_foo-bar = to_upper( ls_foo-bar )."},
  {input: "WRITE foo(*).", output: "WRITE foo."},
  {input: "WRITE foo(+2).", output: "WRITE foo(2)."},
  {input: "WRITE foo+0.", output: "WRITE foo."},
  {input: "WRITE foo+0(*).", output: "WRITE foo."},
  {input: "WRITE foo+0(+2).", output: "WRITE foo+0(2)."},
  {input: "foo+0 = 'a'.", output: "foo = 'a'."},
];

testRuleFix(fixes, ObsoleteStatement);
