import {testRule, testRuleFixSingle} from "./_utils";
import {expect} from "chai";
import {Indentation, IndentationConf} from "../../src/rules/indentation";
import {applyEditList} from "../../src/edit_helper";
import {MemoryFile} from "../../src/files/memory_file";
import {ABAPObject, Config, PrettyPrinter, Registry} from "../../src";

async function run(file: MemoryFile){
  const reg = new Registry().addFile(file);
  await reg.parseAsync();

  const issues = new Indentation().initialize(reg).run(reg.getFirstObject()!);
  return {reg, issues};
}

const tests = [
  {abap: "add 2 to lv_foo.", cnt: 0},
  {abap: "  add 2 to lv_foo.", cnt: 1},
  {abap: "IF foo = bar.\nmoo = 1.\nENDIF.", cnt: 1},
  {abap: "IF foo = bar.\n  moo = 1.\nENDIF.", cnt: 0},
  {abap: "WHILE foo = bar.\n  moo = 1.\nENDWHILE.", cnt: 0},
  {abap: "DO 2 TIMES.\n  moo = 1.\nENDDO.", cnt: 0},
  {abap: "FUNCTION zfunction.\n  moo = 1.\nENDFUNCTION.", cnt: 0},
  {abap: "METHOD bar.\n  moo = 1.", cnt: 0},
  {abap: "CLASS bar IMPLEMENTATION.\n  moo = 1.", cnt: 0},
  {abap: "START-OF-SELECTION.\nPERFORM run.", cnt: 1},
  {abap: "START-OF-SELECTION.\n  PERFORM run.", cnt: 0},
  {abap: "LOAD-OF-PROGRAM.\nbutton_1 = 'Prefixes'(002).", cnt: 1},
  {abap: "LOAD-OF-PROGRAM.\n  button_1 = 'Prefixes'(002).", cnt: 0},
  {abap: "MODULE foo OUTPUT.\n  foo = boo.\nENDMODULE.", cnt: 0},
  {abap: "MODULE foo OUTPUT.\nfoo = boo.\nENDMODULE.", cnt: 1},
  {abap: "SELECT * FROM vbak INTO TABLE lt_vbak.\nWRITE 'foo'.\n", cnt: 0},
  {abap: "MODULE status_2000 OUTPUT.\n  lcl_app=>status_2000( ).\nENDMODULE.", cnt: 0},
  {abap: "SELECT COUNT(*) FROM zaor_review.\nIF sy-subrc = 0.", cnt: 0},
  {abap: "SELECT COUNT( * ) FROM seocompodf.\nIF sy-subrc = 0.", cnt: 0},
  {abap: "SELECT * FROM vbak INTO ls_vbak.\n  WRITE 'foo'.\nENDSELECT.", cnt: 0},
  {abap: "CLASS foo IMPLEMENTATION.\n  PRIVATE SECTION.\n    foo().", cnt: 0},
  {abap: "CLASS foo IMPLEMENTATION.\n  PRIVATE SECTION.\n    foo().\nENDCLASS.", cnt: 0},
  {abap: "AT SELECTION-SCREEN OUTPUT.\n  WRITE 'sdf'.", cnt: 0},
  {abap: "IF foo = bar.\n  WRITE 'sdf'.\nELSEIF moo = boo.\n  WRITE 'sdf'.", cnt: 0},
  {abap: "INTERFACE zif_swag_handler PUBLIC.\n  METHODS meta.\nENDINTERFACE.", cnt: 0},
  {abap: "TRY.\n  CLEANUP.\nENDTRY.", cnt: 0},

  {abap: "CLASS lcl_test DEFINITION.\n" +
    "  PUBLIC SECTION.\n" +
    "  PRIVATE SECTION.\n" +
    "ENDCLASS.\n", cnt: 0},

  {abap: "CLASS lcl_test DEFINITION.\n" +
    "PUBLIC SECTION.\n" +
    "ENDCLASS.\n", cnt: 1},

  {abap: "CLASS lcl_test DEFINITION.\n" +
    "  PUBLIC SECTION.\n" +
    "    DATA: foo TYPE c.\n" +
    "  PRIVATE SECTION.\n" +
    "ENDCLASS.\n", cnt: 0},

  {abap: "AT SELECTION-SCREEN ON EXIT-COMMAND.\n" +
  "  PERFORM exit.\n" +
  "INCLUDE zfsdfoo.\n", cnt: 0},

  {abap: `
IF foo = bar.
  IF moo = foo.
    FIELD-SYMBOLS: <lv_field> TYPE data.

    ASSIGN
      COMPONENT iv_fieldname
      OF STRUCTURE cs_header
      TO <lv_field>.
    ASSERT sy-subrc = 0.
  ENDIF.
ENDIF.`, cnt: 0},

  {abap: `
TEST-INJECTION delete_vars.
  sy-subrc = 0.
END-TEST-INJECTION.`, cnt: 0},

  {abap: `
TEST-SEAM sdf.
  sy-subrc = 0.
END-TEST-SEAM.`, cnt: 0},

  {abap: `
DATA lo_bar TYPE REF TO object.
CASE TYPE OF lo_bar.
  WHEN TYPE zcl_foobar.
ENDCASE.`, cnt: 0},

  {abap: `
DATA lo_bar TYPE REF TO object.
CASE TYPE OF lo_bar.
  WHEN TYPE zcl_foobar.
    WRITE bar.
ENDCASE.`, cnt: 0},

  {abap: `
EXEC SQL.
  TRUNCATE TABLE ZPERF2;
ENDEXEC.`, cnt: 0},

  {abap: `
CATCH SYSTEM-EXCEPTIONS arithmetic_errors = 4 OTHERS = 8.
  WRITE 'hello world'.
ENDCATCH.`, cnt: 0},

  {abap: `
INITIALIZATION.
  PERFORM INIT.
TOP-OF-PAGE.
  PERFORM TOP.`, cnt: 0},

  {abap: `
TOP-OF-PAGE.
  WRITE 'top'.
END-OF-PAGE.
  WRITE 'end'.
START-OF-SELECTION.
  WRITE 'hello'.`, cnt: 0},

  {abap: `
INITIALIZATION.
  PERFORM INIT.
AT USER-COMMAND.
  PERFORM TOP.`, cnt: 0},

  {abap: `WRITE same. WRITE line.`, cnt: 0},
  {abap: `METHOD foo. ENDMETHOD.`, cnt: 0},
  {abap: `CLASS foo IMPLEMENTATION. METHOD foo. ENDMETHOD. ENDCLASS.`, cnt: 0},
  {abap: `CLASS foo IMPLEMENTATION.
  METHOD foo. ENDMETHOD.
ENDCLASS.`, cnt: 0},
  {abap: `CLASS foo IMPLEMENTATION.
  METHOD foo. ENDMETHOD.
  METHOD bar. ENDMETHOD.
ENDCLASS.`, cnt: 0},

  {abap: `
FORM bar.
  define _macro.
    WRITE bar.
    IF sy-subrc <> 0.
      CONTINUE.
    ENDIF.
  end-of-definition.
  _macro.
  _macro.
ENDFORM.`, cnt: 0},

  {abap: `
FORM bar.
  define _macro.
    WRITE bar.
  end-of-definition.
  IF foo = bar.
    _macro.
  ENDIF.
ENDFORM.`, cnt: 0},

  {abap: `
SELECT * FROM bar "sdfsd
    WHERE moo = 2.
  WRITE 'sdf'.
ENDSELECT.`, cnt: 0},

  {abap: `
* sdfsd
SELECT * FROM bar
    WHERE moo = 2.
  WRITE 'sdf'.
ENDSELECT.`, cnt: 0},

  {abap: `
AT LINE-SELECTION.
  WRITE 'Hello'.
AT SELECTION-SCREEN.
  WRITE 'World'.`, cnt: 0},

  {abap: `
SELECTION-SCREEN BEGIN OF BLOCK table_compare WITH FRAME TITLE TEXT-006.
PARAMETERS p_diff AS CHECKBOX DEFAULT abap_true MODIF ID exl.
SELECTION-SCREEN END OF BLOCK table_compare.`, cnt: 0},

  {abap: `
LOOP AT SCREEN.
  WRITE 2.
ENDLOOP.`, cnt: 0},

  {abap: `
REPORT zfoobar.
TABLES pernr.
START-OF-SELECTION.
GET pernr.
  WRITE pernr-pernr.
END-OF-SELECTION.`, cnt: 0},

  {abap: `
LOOP AT tab INTO row.
  AT FIRST.
    WRITE 2.
  ENDAT.
  AT LAST.
    WRITE 2.
  ENDAT.
ENDLOOP.`, cnt: 0},

  {abap: `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_dummy FOR TABLE FUNCTION sdfs.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_dummy BY DATABASE FUNCTION FOR HDB LANGUAGE SQLSCRIPT OPTIONS READ-ONLY.
    RETURN
      SELECT dummy FROM sys.dummy;
  ENDMETHOD.
ENDCLASS.`, cnt: 0},

  {abap: `CLASS lcl_global_func DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_amdp_marker_hdb.
    CLASS-METHODS get_dummy FOR TABLE FUNCTION /test/abc.
ENDCLASS.

CLASS lcl_global_func IMPLEMENTATION.
  METHOD get_dummy BY DATABASE FUNCTION FOR HDB LANGUAGE SQLSCRIPT OPTIONS READ-ONLY.
    RETURN
      SELECT dummy FROM "SYS".dummy WHERE dummy = :var;
  ENDMETHOD.
ENDCLASS.`, cnt: 0},
];

testRule(tests, Indentation);


const tests2 = [
  {abap: "class ycl_something definition public final.\npublic section.\nendclass.\n", cnt: 0},
  {abap: "interface zif_foobar public.\nmethods foo.\nendinterface.\n", cnt: 0},
  {abap: "write hello.\n", cnt: 0},
  {abap: `
SELECTION-SCREEN BEGIN OF BLOCK table_compare WITH FRAME TITLE TEXT-006.
  PARAMETERS p_diff AS CHECKBOX DEFAULT abap_true MODIF ID exl.
SELECTION-SCREEN END OF BLOCK table_compare.`, cnt: 0},
  {abap: " write hello.\n", cnt: 1},
  {abap: `
SELECTION-SCREEN BEGIN OF BLOCK b4.
  SELECTION-SCREEN BEGIN OF LINE.
    SELECTION-SCREEN POSITION 4.
    PARAMETERS p_repol AS CHECKBOX.
    SELECTION-SCREEN COMMENT 9(30) FOR FIELD p_repol.
  SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN END OF BLOCK b4.`, cnt: 0},
  {abap: `
SELECTION-SCREEN BEGIN OF SCREEN 100 AS SUBSCREEN.
  SELECTION-SCREEN BEGIN OF BLOCK b1.
    SELECT-OPTIONS s_repos FOR gv_repo.
  SELECTION-SCREEN END OF BLOCK b1.
SELECTION-SCREEN END OF SCREEN 100.`, cnt: 0},
  {abap: `
SELECTION-SCREEN BEGIN OF TABBED BLOCK b3 FOR 17 LINES.
  SELECTION-SCREEN TAB (40) tab1 USER-COMMAND push1 DEFAULT SCREEN 0100.
  SELECTION-SCREEN TAB (40) tab2 USER-COMMAND push2 DEFAULT SCREEN 0200.
SELECTION-SCREEN END OF BLOCK b3.`, cnt: 0},
];

const config = new IndentationConf();
config.ignoreGlobalClassDefinition = true;
config.selectionScreenBlockIndentation = true;
config.ignoreGlobalInterface = true;

testRule(tests2, Indentation, config);

function testFix(input: string, expected: string) {
  testRuleFixSingle(input, expected, new Indentation());
}

describe("Rule: indentation, test quick fix", () => {

  it("top level", async () => {
    testFix("  WRITE 'hello'.", "WRITE 'hello'.");
  });

  it("inside IF", async () => {
    testFix(`
IF foo = bar.
WRITE 'hello'.
ENDIF.`, `
IF foo = bar.
  WRITE 'hello'.
ENDIF.`);
  });

  it("shift the whole method call to the left", () => {
    testFix(`REPORT zfoobar.
  cl_abap_unit_assert=>assert_equals(
    exp = '1'
    act = 1 ).`, `REPORT zfoobar.
cl_abap_unit_assert=>assert_equals(
  exp = '1'
  act = 1 ).`);
  });

  it("shift right, keeping blank lines and column-one comments", () => {
    testFix(`IF foo = bar.
do_it(
  a = 1 " keep

* comment
  b = 2 ).
ENDIF.`, `IF foo = bar.
  do_it(
    a = 1 " keep

* comment
    b = 2 ).
ENDIF.`);
  });

  it("never remove code on a less indented continuation line", () => {
    testFix(`    do_it(
 a = 1
b = 2 ).`, `do_it(
a = 1
b = 2 ).`);
  });

  it("keep a multiplication operator out of column one", () => {
    testFix(`  result = a
  * b.`, `result = a
 * b.`);
  });

  it("shift a chain once, including its last item", () => {
    testFix(`  WRITE:
    / a, " first
    / b.
WRITE c.`, `WRITE:
  / a, " first
  / b.
WRITE c.`);
  });

  it("Chained statement", async () => {
    const filename = "foo.prog.abap";
    const abap = `
FORM foo.
DATA: foo TYPE i,
moo TYPE i,
bar TYPE i.
ENDFORM.`;
    const result = await run(new MemoryFile(filename, abap));
    const edits = [];
    for (const i of result.issues) {
      const edit = i.getDefaultFix();
      if (edit) {
        edits.push(edit);
      }
    }
    applyEditList(result.reg, edits);
    const foo = result.reg.getFileByName(filename);
    expect(foo?.getRaw()).to.contain("\n  DATA: foo");
  });

  it("dynpro logic", async () => {
    const filename = "zindentation.fugr.screen_0500.abap";
    const abap = `
PROCESS BEFORE OUTPUT.
  MODULE status_0100.

PROCESS AFTER INPUT.
  MODULE user_command_0100.`;
    const result = await run(new MemoryFile(filename, abap));
    expect(result.issues.length).to.equal(0);
  });

  it("dynpro logic", async () => {
    const filename = "zindentation.fugr.screen_0500.abap";
    const abap = `
PROCESS BEFORE OUTPUT.
  MODULE pbo_1001.

PROCESS AFTER INPUT.
  CHAIN.
    FIELD test.
  ENDCHAIN.`;
    const result = await run(new MemoryFile(filename, abap));
    expect(result.issues.length).to.equal(0);
  });

});

describe("Rule: indentation, indentComments", () => {
  const fixAll = async (abap: string, indentComments = true) => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
    await reg.parseAsync();
    const rule = new Indentation();
    const conf = new IndentationConf();
    conf.indentComments = indentComments;
    conf.maxIssuesPerFile = 100;
    rule.setConfig(conf);
    const edits = rule.initialize(reg).run(reg.getFirstObject()!).map(i => i.getDefaultFix()!);
    applyEditList(reg, edits);
    const fixed = reg.getFileByName("zfoo.prog.abap")!.getRaw();

    const config = Config.getDefault();
    const indentation = config.readByRule("indentation");
    indentation.indentComments = indentComments;
    const printed = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const file = (printed.getFirstObject() as ABAPObject).getABAPFiles()[0];
    return {fixed, pretty: new PrettyPrinter(file, config).run()};
  };

  const tests: {name: string, input: string, expected: string, pretty?: string}[] = [
    {name: "block, trailing blanks",
      input: `" top
IF a = b.
" first
      " second  \n    WRITE a.
* star
ENDIF.
  " after`,
      expected: `" top
IF a = b.
  " first
  " second  \n  WRITE a.
* star
ENDIF.
" after`,
      pretty: `" top
IF a = b.
  " first
  " second
  WRITE a.
* star
ENDIF.
" after`},
    {name: "in front of ELSE, both columns are possible",
      input: `IF a = b.
  WRITE a.
" else
ELSE.
  WRITE b.
  " block
ENDIF.`,
      expected: `IF a = b.
  WRITE a.
" else
ELSE.
  WRITE b.
  " block
ENDIF.`},
    {name: "in front of FORM",
      input: `START-OF-SELECTION.
" run
  PERFORM foo.

" the form
FORM foo.
" body
ENDFORM.`,
      expected: `START-OF-SELECTION.
  " run
  PERFORM foo.

" the form
FORM foo.
" body
ENDFORM.`},
    {name: "behind code, and inside a statement",
      input: `IF a = b. " behind
  WRITE: a, " behind
      " inside
    b.
ENDIF.`,
      expected: `IF a = b. " behind
  WRITE: a, " behind
      " inside
    b.
ENDIF.`},
    {name: "macro and native SQL",
      input: `DEFINE _foo.
" macro
write a.
END-OF-DEFINITION.
EXEC SQL.
" native
select
ENDEXEC.`,
      expected: `DEFINE _foo.
" macro
write a.
END-OF-DEFINITION.
EXEC SQL.
" native
select
ENDEXEC.`},
  ];

  for (const test of tests) {
    it(test.name, async () => {
      const result = await fixAll(test.input);
      expect(result.fixed).to.equal(test.expected);
      if (test.name !== "macro and native SQL") {
        expect(result.pretty).to.equal(test.pretty ?? test.expected);
      }
    });
  }

  it("default, comments are not moved", async () => {
    const abap = "IF a = b.\n\" comment\n  WRITE a.\nENDIF.";
    const result = await fixAll(abap, false);
    expect(result.fixed).to.equal(abap);
    expect(result.pretty).to.equal(abap);
  });
});
