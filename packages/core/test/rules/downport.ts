/* eslint-disable max-len */
import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {CheckSyntax, Downport, ParserError} from "../../src/rules";
import {Config} from "../../src/config";
import {testRuleFixAll, testRuleFixCount} from "./_utils";
import {IConfiguration} from "../../src/_config";
import {Version} from "../../src/version";
import {Issue} from "../../src/issue";
import {IFile} from "../../src/files/_ifile";
import {applyEditSingle} from "../../src/edit_helper";

function buildConfig(version: Version): IConfiguration {
  const conf = Config.getDefault().get();
  conf.syntax.version = version;
  const conf702 = new Config(JSON.stringify(conf));
  return conf702;
}

function testFix(input: string, expected: string, extraFiles?: IFile[], count = 1, version = Version.v702) {
  testRuleFixCount(input, expected, new Downport(), buildConfig(version), extraFiles, false, count);
}

function testFixAll(input: string, expected: string, extraFiles?: IFile[], version = Version.v702) {
  testRuleFixAll(input, expected, new Downport(), buildConfig(version), extraFiles);
}

async function findIssues(abap: string, version = Version.v702): Promise<readonly Issue[]> {
  const reg = new Registry(buildConfig(version)).addFile(new MemoryFile("zdownport.prog.abap", abap));
  await reg.parseAsync();
  const rule = new Downport();
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

describe("Rule: downport", () => {

  it("parser error", async () => {
    const issues = await findIssues("parser error");
    expect(issues.length).to.equal(0);
  });

  it("VALUE #( ) longer than 28000 characters is downported", async () => {
    const rows: string[] = [];
    for (let i = 0; i < 400; i++) {
      rows.push("  ( name = `" + "n".repeat(40) + i + "` intro = `" + "t".repeat(40) + i + "` )");
    }
    const abap = `TYPES: BEGIN OF ty_row,
         name  TYPE string,
         intro TYPE string,
       END OF ty_row.
DATA result TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
result = VALUE #(
` + rows.join("\n") + " ).";
    expect(abap.length).to.be.greaterThan(28000);
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Downport VALUE");
    expect(issues[0].getDefaultFix()).to.not.equal(undefined);
  });

  it("all okay, pass along", async () => {
    const issues = await findIssues("WRITE bar.");
    expect(issues.length).to.equal(0);
  });

  it("CALL FUNCTION, ok, no downport", async () => {
    const issues = await findIssues(`CALL FUNCTION 'SCMS_BASE64_ENCODE_STR'
  EXPORTING
    input  = temp1
  IMPORTING
    output = lv_string.`);
    expect(issues.length).to.equal(0);
  });

// todo, this example can actually be implemented?
  it("try downport voided value", async () => {
    const issues = await findIssues("DATA(bar) = VALUE asdf( ).");
    expect(issues.length).to.equal(1);
  });

// todo, this example can actually be implemented?
  it("try downport unknown type", async () => {
    const issues = await findIssues("DATA(bar) = VALUE zfoobar( ).");
    expect(issues.length).to.equal(1);
  });

  it("try downport unknown type, 2", async () => {
    const issues = await findIssues(`
    TYPES ty_bar TYPE STANDARD TABLE OF zfoobar WITH DEFAULT KEY.
    DATA(bar) = VALUE ty_bar( ).`);
    expect(issues.length).to.equal(1);
  });

  it("downport voided LOOP fs", async () => {
    const abap = `FORM bar.
  DATA lt_rows TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
  LOOP AT lt_rows ASSIGNING FIELD-SYMBOL(<lv_row>).
  ENDLOOP.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_rows TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
  FIELD-SYMBOLS <lv_row> LIKE LINE OF lt_rows.
  LOOP AT lt_rows ASSIGNING <lv_row>.
  ENDLOOP.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("downport voided LOOP data", async () => {
    const abap = `FORM bar.
  DATA lt_rows TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
  LOOP AT lt_rows INTO DATA(moo).
  ENDLOOP.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_rows TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
  DATA moo LIKE LINE OF lt_rows.
  LOOP AT lt_rows INTO moo.
  ENDLOOP.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("open abap, downport voided LOOP data", async () => {
    const abap = `FORM bar.
  TYPES ty_foo TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
  DATA lt_rows TYPE ty_foo.
  LOOP AT lt_rows INTO DATA(moo).
  ENDLOOP.
ENDFORM.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("Use CREATE OBJECT instead of NEW", async () => {
    const issues = await findIssues("foo = NEW #( ).");
    expect(issues.length).to.equal(1);
  });

  it("quick fix, Use CREATE OBJECT instead of NEW", async () => {
    const abap = "foo = NEW #( ).";
    const expected = "CREATE OBJECT foo.";
    testFix(abap, expected);
  });

  it("quick fix, Use CREATE OBJECT instead of NEW, lower case", async () => {
    const abap = "foo = new #( ).";
    const expected = "CREATE OBJECT foo.";
    testFix(abap, expected);
  });

  it("test position of quick fix is second line", async () => {
    const abap = "DATA foo TYPE REF TO object.\nfoo = NEW #( ).";
    const expected = "DATA foo TYPE REF TO object.\nCREATE OBJECT foo.";
    testFix(abap, expected);
  });

  it("quick fix, with TYPE", async () => {
    const abap = "foo = NEW zcl_bar( ).";
    const expected = "CREATE OBJECT foo TYPE zcl_bar.";
    testFix(abap, expected);
  });

  it("with a parameter", async () => {
    testFix("foo = NEW #( foo = bar ).", "CREATE OBJECT foo EXPORTING foo = bar.");
  });

  it("NEW #( ) into a typed data reference, CREATE DATA", async () => {
    const abap = `DATA mr TYPE REF TO string.
mr = NEW #( ).`;
    const expected = `DATA mr TYPE REF TO string.
CREATE DATA mr.`;
    testFix(abap, expected);
  });

  it("NEW #( value ) into a typed data reference, CREATE DATA and the value", async () => {
    const abap = `DATA mr TYPE REF TO string.
mr = NEW #( \`x\` ).`;
    const expected = `DATA mr TYPE REF TO string.
CREATE DATA mr.
mr->* = \`x\`.`;
    testFix(abap, expected);
  });

  it("NEW type( value ) into a generic data reference, through a field symbol", async () => {
    const abap = `DATA md TYPE REF TO data.
md = NEW string( \`y\` ).`;
    const expected = `DATA md TYPE REF TO data.
FIELD-SYMBOLS <temp1> TYPE any.
CREATE DATA md TYPE string.
ASSIGN md->* TO <temp1>.
<temp1> = \`y\`.`;
    testFix(abap, expected);
  });

  it("NEW type( ) into a generic data reference", async () => {
    const abap = `DATA md TYPE REF TO data.
md = NEW i( ).`;
    const expected = `DATA md TYPE REF TO data.
CREATE DATA md TYPE i.`;
    testFix(abap, expected);
  });

  it("NEW #( value ) into a data reference component, CREATE DATA and the value", async () => {
    const abap = `TYPES: BEGIN OF ty, ref TYPE REF TO i, END OF ty.
DATA result TYPE ty.
result-ref = NEW #( 4 ).`;
    const expected = `TYPES: BEGIN OF ty, ref TYPE REF TO i, END OF ty.
DATA result TYPE ty.
CREATE DATA result-ref.
result-ref->* = 4.`;
    testFix(abap, expected);
  });

  it("NEW #( ) into a data reference component, CREATE DATA", async () => {
    const abap = `TYPES: BEGIN OF ty, ref TYPE REF TO string, END OF ty.
DATA result TYPE ty.
result-ref = NEW #( ).`;
    const expected = `TYPES: BEGIN OF ty, ref TYPE REF TO string, END OF ty.
DATA result TYPE ty.
CREATE DATA result-ref.`;
    testFix(abap, expected);
  });

  it("NEW type( ) into a typed data reference, CREATE DATA", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lrs TYPE REF TO ty_s.
lrs = NEW ty_s( ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lrs TYPE REF TO ty_s.
CREATE DATA lrs TYPE ty_s.`;
    testFix(abap, expected);
  });

  it("NEW type( components ) into a data reference, CREATE DATA and VALUE", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, b TYPE string, END OF ty_s.
DATA lrs TYPE REF TO ty_s.
lrs = NEW ty_s( a = 1 b = \`x\` ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, b TYPE string, END OF ty_s.
DATA lrs TYPE REF TO ty_s.
CREATE DATA lrs TYPE ty_s.
lrs->* = VALUE ty_s( a = 1 b = \`x\` ).`;
    testFix(abap, expected);
  });

  it("NEW type( rows ) into a data reference, CREATE DATA and VALUE", async () => {
    const abap = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
lr = NEW ty_t( ( \`a\` ) ( \`b\` ) ).`;
    const expected = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
CREATE DATA lr TYPE ty_t.
lr->* = VALUE ty_t( ( \`a\` ) ( \`b\` ) ).`;
    testFix(abap, expected);
  });

  it("NEW type( rows ) into a data reference, all the way down", async () => {
    const abap = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
lr = NEW ty_t( ( \`a\` ) ( \`b\` ) ).`;
    const expected = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
CREATE DATA lr TYPE ty_t.
DATA temp1 TYPE ty_t.
CLEAR temp1.
INSERT \`a\` INTO TABLE temp1.
INSERT \`b\` INTO TABLE temp1.
lr->* = temp1.`;
    testFixAll(abap, expected);
  });

  it("NEW type( one row ) into a data reference, a row and not a value", async () => {
    const abap = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
lr = NEW ty_t( ( \`a\` ) ).`;
    const expected = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
CREATE DATA lr TYPE ty_t.
lr->* = VALUE ty_t( ( \`a\` ) ).`;
    testFix(abap, expected);
  });

  it("NEW type( table ) into a data reference, the value as it is", async () => {
    const abap = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lt TYPE ty_t.
DATA lr TYPE REF TO ty_t.
lr = NEW ty_t( lt ).`;
    const expected = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lt TYPE ty_t.
DATA lr TYPE REF TO ty_t.
CREATE DATA lr TYPE ty_t.
lr->* = lt.`;
    testFix(abap, expected);
  });

  it("NEW type( LET and components ) into a data reference, CREATE DATA and VALUE", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lrs TYPE REF TO ty_s.
lrs = NEW ty_s( LET x = 1 IN a = x ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lrs TYPE REF TO ty_s.
CREATE DATA lrs TYPE ty_s.
lrs->* = VALUE ty_s( LET x = 1 IN a = x ).`;
    testFix(abap, expected);
  });

  it("NEW type( LET and a single value ) into a data reference, CREATE DATA and CONV", async () => {
    const abap = `DATA lr TYPE REF TO i.
lr = NEW i( LET x = 1 IN x + 1 ).`;
    const expected = `DATA lr TYPE REF TO i.
CREATE DATA lr TYPE i.
lr->* = CONV i( LET x = 1 IN x + 1 ).`;
    testFix(abap, expected);
  });

  it("NEW type( LET and a table ) into a data reference, CREATE DATA and CONV", async () => {
    const abap = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lt TYPE ty_t.
DATA lr TYPE REF TO ty_t.
lr = NEW ty_t( LET x = lt IN x ).`;
    const expected = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lt TYPE ty_t.
DATA lr TYPE REF TO ty_t.
CREATE DATA lr TYPE ty_t.
lr->* = CONV ty_t( LET x = lt IN x ).`;
    testFix(abap, expected);
  });

  it("NEW class( LET and parameters ), no fix, CREATE OBJECT does not take LET", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING p TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
DATA lo TYPE REF TO lcl.
lo = NEW lcl( LET x = 1 IN p = x ).`;
    expect((await findIssues(abap)).length).to.equal(0);
  });

  it("NEW class( LET without parameters ), no fix, CREATE OBJECT does not take LET", async () => {
    const abap = `CLASS lcl DEFINITION.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA lo TYPE REF TO lcl.
lo = NEW lcl( LET x = 1 IN ).`;
    expect((await findIssues(abap)).length).to.equal(0);
  });

  it("NEW #( rows ) into a typed data reference, CREATE DATA and VALUE", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
TYPES ty_t TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
lr = NEW #( ( a = 1 ) ( a = 2 ) ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
TYPES ty_t TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
CREATE DATA lr.
lr->* = VALUE #( ( a = 1 ) ( a = 2 ) ).`;
    testFix(abap, expected);
  });

  it("NEW #( components ) into a data reference component, all the way down", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
TYPES: BEGIN OF ty, ref TYPE REF TO ty_s, END OF ty.
DATA result TYPE ty.
result-ref = NEW #( a = 1 ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
TYPES: BEGIN OF ty, ref TYPE REF TO ty_s, END OF ty.
DATA result TYPE ty.
CREATE DATA result-ref.
CLEAR result-ref->*.
result-ref->*-a = 1.`;
    testFixAll(abap, expected);
  });

  it("NEW type( components ) into a generic data reference, VALUE through a field symbol", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA md TYPE REF TO data.
md = NEW ty_s( a = 1 ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA md TYPE REF TO data.
FIELD-SYMBOLS <temp1> TYPE any.
CREATE DATA md TYPE ty_s.
ASSIGN md->* TO <temp1>.
<temp1> = VALUE ty_s( a = 1 ).`;
    testFix(abap, expected);
  });

  it("NEW type( ) of a table type into an inline declaration, CREATE DATA", async () => {
    const abap = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA(lr) = NEW ty_t( ).`;
    const expected = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lr TYPE REF TO ty_t.
CREATE DATA lr TYPE ty_t.`;
    testFix(abap, expected);
  });

  it("NEW type( rows ) into an inline declaration, indented", async () => {
    const abap = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
IF 1 = 2.
  DATA(lr) = NEW ty_t( ( \`a\` ) ( \`b\` ) ).
ENDIF.`;
    const expected = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
IF 1 = 2.
  DATA lr TYPE REF TO ty_t.
  CREATE DATA lr TYPE ty_t.
  lr->* = VALUE ty_t( ( \`a\` ) ( \`b\` ) ).
ENDIF.`;
    testFix(abap, expected);
  });

  it("NEW type( components ) into an inline declaration, all the way down", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA(lrs) = NEW ty_s( a = 1 ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lrs TYPE REF TO ty_s.
CREATE DATA lrs TYPE ty_s.
DATA temp1 TYPE ty_s.
CLEAR temp1.
temp1-a = 1.
lrs->* = temp1.`;
    testFixAll(abap, expected);
  });

  it("NEW type( rows ) as a method argument, a typed helper reference", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lo TYPE REF TO lcl.
lo->m( NEW ty_t( ( \`a\` ) ) ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lo TYPE REF TO lcl.
DATA temp1 TYPE REF TO ty_t.
CREATE DATA temp1.
temp1->* = VALUE ty_t( ( \`a\` ) ).
lo->m( temp1 ).`;
    testFix(abap, expected);
  });

  it("NEW type( ) as a method argument, a typed helper reference", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lo TYPE REF TO lcl.
lo->m( NEW ty_s( ) ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lo TYPE REF TO lcl.
DATA temp1 TYPE REF TO ty_s.
CREATE DATA temp1.
lo->m( temp1 ).`;
    testFix(abap, expected);
  });

  it("NEW type( value ) of a built-in type as a method argument", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA lo TYPE REF TO lcl.
lo->m( NEW string( \`x\` ) ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA lo TYPE REF TO lcl.
DATA temp1 TYPE REF TO string.
CREATE DATA temp1.
temp1->* = \`x\`.
lo->m( temp1 ).`;
    testFix(abap, expected);
  });

  it("NEW type( components ) as a method argument, indented", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lo TYPE REF TO lcl.
IF lo IS BOUND.
  lo->m( NEW ty_s( a = 1 ) ).
ENDIF.`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
DATA lo TYPE REF TO lcl.
IF lo IS BOUND.
  DATA temp1 TYPE REF TO ty_s.
  CREATE DATA temp1.
  temp1->* = VALUE ty_s( a = 1 ).
  lo->m( temp1 ).
ENDIF.`;
    testFix(abap, expected);
  });

  it("NEW type( components ) into a data reference component, a typed helper reference", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
TYPES: BEGIN OF ty, ref TYPE REF TO ty_s, END OF ty.
DATA result TYPE ty.
result-ref = NEW ty_s( a = 1 ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
TYPES: BEGIN OF ty, ref TYPE REF TO ty_s, END OF ty.
DATA result TYPE ty.
DATA temp1 TYPE REF TO ty_s.
CREATE DATA temp1.
temp1->* = VALUE ty_s( a = 1 ).
result-ref = temp1.`;
    testFix(abap, expected);
  });

  it("NEW type( components ) into a data reference component, all the way down", async () => {
    const abap = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
TYPES: BEGIN OF ty, ref TYPE REF TO ty_s, END OF ty.
DATA result TYPE ty.
result-ref = NEW ty_s( a = 1 ).`;
    const expected = `TYPES: BEGIN OF ty_s, a TYPE i, END OF ty_s.
TYPES: BEGIN OF ty, ref TYPE REF TO ty_s, END OF ty.
DATA result TYPE ty.
DATA temp1 TYPE REF TO ty_s.
CREATE DATA temp1.
DATA temp2 TYPE ty_s.
CLEAR temp2.
temp2-a = 1.
temp1->* = temp2.
result-ref = temp1.`;
    testFixAll(abap, expected);
  });

  it("NEW type( one row ) into a generic data reference, a row and not a value", async () => {
    const abap = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA md TYPE REF TO data.
md = NEW ty_t( ( \`a\` ) ).`;
    const expected = `TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA md TYPE REF TO data.
FIELD-SYMBOLS <temp1> TYPE any.
CREATE DATA md TYPE ty_t.
ASSIGN md->* TO <temp1>.
<temp1> = VALUE ty_t( ( \`a\` ) ).`;
    testFix(abap, expected);
  });

  it("NEW of a class as a method argument, CREATE OBJECT as before", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA lo TYPE REF TO lcl.
lo->m( NEW lcl( ) ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING ir TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA lo TYPE REF TO lcl.
DATA temp1 TYPE REF TO lcl.
CREATE OBJECT temp1 TYPE lcl.
lo->m( temp1 ).`;
    testFix(abap, expected);
  });

  it("NEW of a type of a class into an inline declaration, all the way down", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
START-OF-SELECTION.
  DATA(lr) = NEW lcl=>ty_t( ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
START-OF-SELECTION.
  DATA lr TYPE REF TO lcl=>ty_t.
  CREATE DATA lr TYPE lcl=>ty_t.`;
    testFixAll(abap, expected);
  });

  it("NEW of a type of an interface with rows, CREATE DATA and VALUE", async () => {
    const abap = `INTERFACE lif.
  TYPES ty TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
ENDINTERFACE.
DATA lr TYPE REF TO lif=>ty.
lr = NEW lif=>ty( ( \`a\` ) ( \`b\` ) ).`;
    const expected = `INTERFACE lif.
  TYPES ty TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
ENDINTERFACE.
DATA lr TYPE REF TO lif=>ty.
CREATE DATA lr TYPE lif=>ty.
lr->* = VALUE lif=>ty( ( \`a\` ) ( \`b\` ) ).`;
    testFix(abap, expected);
  });

  it("NEW of a class into an inline declaration stays CREATE OBJECT", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING a TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA(lo) = NEW lcl( a = 1 ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING a TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  CREATE OBJECT lo TYPE lcl EXPORTING a = 1.`;
    testFixAll(abap, expected);
  });

  it("NEW of a class with parameters into a declared object reference stays CREATE OBJECT", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING a TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  lo = NEW #( a = 1 ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING a TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  CREATE OBJECT lo EXPORTING a = 1.`;
    testFix(abap, expected);
  });

  it("NEW of a void type with parameters stays CREATE OBJECT", async () => {
    const abap = `DATA lv TYPE REF TO cl_voided.
lv = NEW cl_voided( a = 1 ).`;
    const expected = `DATA lv TYPE REF TO cl_voided.
CREATE OBJECT lv TYPE cl_voided EXPORTING a = 1.`;
    testFix(abap, expected);
  });

  it("NEW of a void type into an inline declaration, outlined as before", async () => {
    const abap = `DATA(lv) = NEW cl_voided( a = 1 ).`;
    const expected = `DATA temp1 TYPE REF TO cl_voided.
CREATE OBJECT temp1 TYPE cl_voided EXPORTING a = 1.
DATA(lv) = temp1.`;
    testFix(abap, expected);
  });

  it("NEW into an object reference stays CREATE OBJECT", async () => {
    const abap = `DATA mo TYPE REF TO object.
mo = NEW #( ).`;
    const expected = `DATA mo TYPE REF TO object.
CREATE OBJECT mo.`;
    testFix(abap, expected);
  });

  it("Not top level source NEW", async () => {
    const abap = `CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS m RETURNING VALUE(val) TYPE string.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA temp1 TYPE string.
  temp1 = to_lower( NEW lcl_bar( )->m( ) ).
ENDFORM.`;

    const expected = `CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS m RETURNING VALUE(val) TYPE string.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA temp1 TYPE string.
  DATA temp2 TYPE REF TO lcl_bar.
  CREATE OBJECT temp2 TYPE lcl_bar.
  temp1 = to_lower( temp2->m( ) ).
ENDFORM.`;

    testFix(abap, expected);
  });

  it("Outline DATA i definition", async () => {
    const abap = "DATA(foo) = 2.";
    const expected = "DATA foo TYPE i.\nfoo = 2.";
    testFix(abap, expected);
  });

  it("Outline DATA string definition", async () => {
    const abap = "DATA(foo) = |sdfdsfds|.";
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
  });

  it("Outline DATA and NEW, apply outline first", async () => {
    const abap = `
    CLASS lcl_class DEFINITION.
    ENDCLASS.
    CLASS lcl_class IMPLEMENTATION.
    ENDCLASS.
    DATA(lo_text) = NEW lcl_class( ).`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("Outline");
  });

  it("NEW, with default parameter to constructor", async () => {
    const abap = `
CLASS lcl_class DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING str TYPE string.
ENDCLASS.
CLASS lcl_class IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA lo_text TYPE REF TO lcl_class.
  lo_text = NEW lcl_class( 'bar' ).
ENDFORM.`;

    const expected = `
CLASS lcl_class DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING str TYPE string.
ENDCLASS.
CLASS lcl_class IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA lo_text TYPE REF TO lcl_class.
  CREATE OBJECT lo_text TYPE lcl_class EXPORTING STR = 'bar'.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("NEW, inferred type with default parameter", async () => {
    const abap = `
CLASS lcl_class DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING str TYPE string.
ENDCLASS.
CLASS lcl_class IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA lo_text TYPE REF TO lcl_class.
  lo_text = NEW #( 'bar' ).
ENDFORM.`;

    const expected = `
CLASS lcl_class DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING str TYPE string.
ENDCLASS.
CLASS lcl_class IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA lo_text TYPE REF TO lcl_class.
  CREATE OBJECT lo_text EXPORTING STR = 'bar'.
ENDFORM.`;

    testFix(abap, expected);
  });

  describe("NEW with a positional argument that has parameters of its own", () => {
    const definition = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING parent TYPE REF TO lcl OPTIONAL.
    METHODS get IMPORTING row TYPE i column TYPE i RETURNING VALUE(result) TYPE REF TO lcl.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD get.
    result = me.
  ENDMETHOD.
  METHOD run.
    DATA lo_child TYPE REF TO lcl.
`;

    it("a method call, passed to the default parameter", async () => {
      const abap = definition + `    lo_child = NEW #( get( row = 1 column = 2 ) ).
  ENDMETHOD.
ENDCLASS.`;
      const expected = definition + `    CREATE OBJECT lo_child EXPORTING PARENT = get( row = 1 column = 2 ).
  ENDMETHOD.
ENDCLASS.`;
      testFix(abap, expected);
    });

    it("a method call, explicit type, passed to the default parameter", async () => {
      const abap = definition + `    lo_child = NEW lcl( get( row = 1 column = 2 ) ).
  ENDMETHOD.
ENDCLASS.`;
      const expected = definition + `    CREATE OBJECT lo_child TYPE lcl EXPORTING PARENT = get( row = 1 column = 2 ).
  ENDMETHOD.
ENDCLASS.`;
      testFix(abap, expected);
    });

    it("a NEW with named arguments, outlined and passed to the default parameter", async () => {
      const abap = definition + `    lo_child = NEW #( NEW lcl( parent = me ) ).
  ENDMETHOD.
ENDCLASS.`;
      const expected = definition + `    DATA temp1 TYPE REF TO lcl.
    CREATE OBJECT temp1 TYPE lcl EXPORTING parent = me.
    CREATE OBJECT lo_child EXPORTING PARENT = temp1.
  ENDMETHOD.
ENDCLASS.`;
      testFixAll(abap, expected);
    });

    it("a variable, passed to the default parameter as before", async () => {
      const abap = definition + `    lo_child = NEW #( me ).
  ENDMETHOD.
ENDCLASS.`;
      const expected = definition + `    CREATE OBJECT lo_child EXPORTING PARENT = me.
  ENDMETHOD.
ENDCLASS.`;
      testFix(abap, expected);
    });

    it("a method call with a parameter name, as before", async () => {
      const abap = definition + `    lo_child = NEW #( parent = get( row = 1 column = 2 ) ).
  ENDMETHOD.
ENDCLASS.`;
      const expected = definition + `    CREATE OBJECT lo_child EXPORTING parent = get( row = 1 column = 2 ).
  ENDMETHOD.
ENDCLASS.`;
      testFix(abap, expected);
    });
  });

  it("outline, returning table, global type definition", async () => {
    const abap = `
    TYPES tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.

    CLASS lcl_class DEFINITION.
      PUBLIC SECTION.
        CLASS-METHODS m RETURNING VALUE(val) TYPE tab.
    ENDCLASS.

    CLASS lcl_class IMPLEMENTATION.
      METHOD m.
      ENDMETHOD.
    ENDCLASS.

    FORM bar.
      DATA(bar) = lcl_class=>m( ).
    ENDFORM.`;

    const expected = `
    TYPES tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.

    CLASS lcl_class DEFINITION.
      PUBLIC SECTION.
        CLASS-METHODS m RETURNING VALUE(val) TYPE tab.
    ENDCLASS.

    CLASS lcl_class IMPLEMENTATION.
      METHOD m.
      ENDMETHOD.
    ENDCLASS.

    FORM bar.
      DATA bar TYPE tab.
      bar = lcl_class=>m( ).
    ENDFORM.`;

    testFix(abap, expected);
  });

  it("outline, returning table, type part of class definition", async () => {
    const abap = `
    CLASS lcl_class DEFINITION.
      PUBLIC SECTION.
        TYPES tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
        CLASS-METHODS m RETURNING VALUE(val) TYPE tab.
    ENDCLASS.

    CLASS lcl_class IMPLEMENTATION.
      METHOD m.
      ENDMETHOD.
    ENDCLASS.

    FORM bar.
      DATA(bar) = lcl_class=>m( ).
    ENDFORM.`;

    const expected = `
    CLASS lcl_class DEFINITION.
      PUBLIC SECTION.
        TYPES tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
        CLASS-METHODS m RETURNING VALUE(val) TYPE tab.
    ENDCLASS.

    CLASS lcl_class IMPLEMENTATION.
      METHOD m.
      ENDMETHOD.
    ENDCLASS.

    FORM bar.
      DATA bar TYPE lcl_class=>tab.
      bar = lcl_class=>m( ).
    ENDFORM.`;

    testFix(abap, expected);
  });

  it("outline, returning object reference", async () => {
    const abap = `
    CLASS lcl_class DEFINITION.
      PUBLIC SECTION.
        CLASS-METHODS m RETURNING VALUE(val) TYPE REF TO lcl_class.
    ENDCLASS.

    CLASS lcl_class IMPLEMENTATION.
      METHOD m.
      ENDMETHOD.
    ENDCLASS.

    FORM bar.
      DATA(foobar) = lcl_class=>m( ).
    ENDFORM.`;

    const expected = `
    CLASS lcl_class DEFINITION.
      PUBLIC SECTION.
        CLASS-METHODS m RETURNING VALUE(val) TYPE REF TO lcl_class.
    ENDCLASS.

    CLASS lcl_class IMPLEMENTATION.
      METHOD m.
      ENDMETHOD.
    ENDCLASS.

    FORM bar.
      DATA foobar TYPE REF TO lcl_class.
      foobar = lcl_class=>m( ).
    ENDFORM.`;

    testFix(abap, expected);
  });

  it("outline, READ TABLE INTO", async () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    APPEND 2 TO tab.
    READ TABLE tab INDEX 1 INTO DATA(row).`;

    const expected = `
    DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    APPEND 2 TO tab.
    DATA row TYPE i.
    READ TABLE tab INDEX 1 INTO row.`;

    testFix(abap, expected);
  });

  it("EMPTY KEY quick fix", async () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.`;
    const expected = `DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.`;
    testFix(abap, expected);
  });

  it("EMPTY KEY quick fix, lower case", async () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF i WITH empty key.`;
    const expected = `DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT key.`;
    testFix(abap, expected);
  });

  it("EMPTY KEY quick fix, structured", async () => {
    const abap = `TYPES:
  BEGIN OF ty_line,
    origin TYPE voided,
    pedime TYPE STANDARD TABLE OF string WITH EMPTY KEY,
  END OF ty_line.`;
    const expected = `TYPES:
  BEGIN OF ty_line,
    origin TYPE voided,
    pedime TYPE STANDARD TABLE OF string WITH DEFAULT KEY,
  END OF ty_line.`;
    testFix(abap, expected);
  });

  it("EMPTY KEY quick fix, voided", async () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF voided WITH EMPTY KEY.`;
    const expected = `DATA tab TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.`;
    testFix(abap, expected);
  });

  it("EMPTY KEY quick fix, CREATE DATA dynamic line type", async () => {
    const abap = `FORM bar USING iv_text TYPE string.
  DATA lr TYPE REF TO data.
  CREATE DATA lr TYPE STANDARD TABLE OF (iv_text) WITH EMPTY KEY.
ENDFORM.`;
    const expected = `FORM bar USING iv_text TYPE string.
  DATA lr TYPE REF TO data.
  CREATE DATA lr TYPE STANDARD TABLE OF (iv_text) WITH DEFAULT KEY.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("EMPTY KEY quick fix, CREATE DATA static line type, lower case", async () => {
    const abap = `FORM bar.
  DATA lr TYPE REF TO data.
  create data lr type table of i with empty key.
ENDFORM.`;
    const expected = `FORM bar.
  DATA lr TYPE REF TO data.
  create data lr type table of i with DEFAULT key.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("EMPTY KEY quick fix, CREATE DATA LIKE", async () => {
    const abap = `FORM bar.
  DATA lr TYPE REF TO data.
  DATA lv_int TYPE i.
  CREATE DATA lr LIKE STANDARD TABLE OF lv_int WITH EMPTY KEY.
ENDFORM.`;
    const expected = `FORM bar.
  DATA lr TYPE REF TO data.
  DATA lv_int TYPE i.
  CREATE DATA lr LIKE STANDARD TABLE OF lv_int WITH DEFAULT KEY.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("CREATE DATA with DEFAULT KEY, no downport", async () => {
    const abap = `FORM bar USING iv_text TYPE string.
  DATA lr TYPE REF TO data.
  CREATE DATA lr TYPE STANDARD TABLE OF (iv_text) WITH DEFAULT KEY.
ENDFORM.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("downport CAST", async () => {
    const abap = `
    CLASS lcl_class DEFINITION.
    ENDCLASS.
    CLASS lcl_class IMPLEMENTATION.
    ENDCLASS.
    FORM bar.
      DATA obj TYPE REF TO object.
      DATA foo TYPE REF TO object.
      foo = CAST lcl_class( obj ).
    ENDFORM.`;

    const expected = `
    CLASS lcl_class DEFINITION.
    ENDCLASS.
    CLASS lcl_class IMPLEMENTATION.
    ENDCLASS.
    FORM bar.
      DATA obj TYPE REF TO object.
      DATA foo TYPE REF TO object.
      DATA temp1 TYPE REF TO lcl_class.
      temp1 ?= obj.
      foo = temp1.
    ENDFORM.`;

    testFix(abap, expected);
  });

  it("SPLIT into table", async () => {
    const abap = `
  DATA lv_text TYPE string.
  SPLIT lv_text AT |bar| INTO TABLE DATA(lt_rows).`;

    const expected = `
  DATA lv_text TYPE string.
  DATA lt_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  SPLIT lv_text AT |bar| INTO TABLE lt_rows.`;

    testFix(abap, expected);
  });

  it("LOOP assigning inline field symbol", async () => {
    const abap = `
  DATA lt_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  LOOP AT lt_rows ASSIGNING FIELD-SYMBOL(<lv_row>).
  ENDLOOP.`;

    const expected = `
  DATA lt_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  FIELD-SYMBOLS <lv_row> LIKE LINE OF lt_rows.
  LOOP AT lt_rows ASSIGNING <lv_row>.
  ENDLOOP.`;

    testFix(abap, expected);
  });

  it("CONV xstring", async () => {
    const abap = `
    DATA len TYPE i.
    len = xstrlen( CONV xstring( |AA| ) ).`;

    const expected = `
    DATA len TYPE i.
    DATA temp1 TYPE xstring.
    temp1 = |AA|.
    len = xstrlen( temp1 ).`;

    testFix(abap, expected);
  });

  it("CONV with LET, two variables, the second uses the first", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
lv_text = CONV string( LET lv_x = lv_a lv_y = lv_x && \`1\` IN |{ lv_x }{ lv_y }| ).`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
DATA lv_x TYPE string.
lv_x = lv_a.
DATA lv_y TYPE string.
lv_y = lv_x && \`1\`.
temp1 = |{ lv_x }{ lv_y }|.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  it("CONV # with LET, indented", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
IF lv_n = 1.
  lv_text = CONV #( LET lv_x = lv_n IN lv_x + 1 ).
ENDIF.`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
IF lv_n = 1.
  DATA temp1 TYPE string.
  DATA lv_x TYPE i.
  lv_x = lv_n.
  temp1 = lv_x + 1.
  lv_text = temp1.
ENDIF.`;

    testFixAll(abap, expected);
  });

  it("CAST with LET", async () => {
    const abap = `
DATA lo_obj TYPE REF TO object.
DATA lx_root TYPE REF TO cx_root.
lx_root = CAST cx_root( LET lo_x = lo_obj IN lo_x ).`;

    const expected = `
DATA lo_obj TYPE REF TO object.
DATA lx_root TYPE REF TO cx_root.
DATA temp1 TYPE REF TO cx_root.
DATA lo_x TYPE REF TO object.
lo_x = lo_obj.
temp1 ?= lo_x.
lx_root = temp1.`;

    testFixAll(abap, expected);
  });

  it("CONV d", async () => {
    const abap = `
    DATA char8 TYPE c LENGTH 8.
    DATA bar TYPE d.
    char8 = '20210101'.
    bar = CONV d( char8 ).`;

    const expected = `
    DATA char8 TYPE c LENGTH 8.
    DATA bar TYPE d.
    char8 = '20210101'.
    DATA temp1 TYPE d.
    temp1 = char8.
    bar = temp1.`;

    testFix(abap, expected);
  });

  it("code after NEW", async () => {
    const abap = `
CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    METHODS run
      RETURNING VALUE(self) TYPE REF TO lcl_clas.
ENDCLASS.
CLASS lcl_clas IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA lo_module TYPE REF TO lcl_clas.
  lo_module = NEW lcl_clas( )->run( ).
ENDFORM.`;

    const expected = `
CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    METHODS run
      RETURNING VALUE(self) TYPE REF TO lcl_clas.
ENDCLASS.
CLASS lcl_clas IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA lo_module TYPE REF TO lcl_clas.
  DATA temp1 TYPE REF TO lcl_clas.
  CREATE OBJECT temp1 TYPE lcl_clas.
  lo_module = temp1->run( ).
ENDFORM.`;

    testFix(abap, expected);
  });

  it("outline structure type", async () => {
    const abap = `
CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_structure,
             field TYPE i,
           END OF ty_structure.
    CLASS-METHODS run
      RETURNING VALUE(structure) TYPE ty_structure.
ENDCLASS.
CLASS lcl_clas IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA(struc) = lcl_clas=>run( ).
ENDFORM.`;

    const expected = `
CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_structure,
             field TYPE i,
           END OF ty_structure.
    CLASS-METHODS run
      RETURNING VALUE(structure) TYPE ty_structure.
ENDCLASS.
CLASS lcl_clas IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA struc TYPE lcl_clas=>ty_structure.
  struc = lcl_clas=>run( ).
ENDFORM.`;

    testFix(abap, expected);
  });

  it("LOOP AT method call", async () => {
    const abap = `
CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    CLASS-METHODS run RETURNING VALUE(tab) TYPE ty_tab.
ENDCLASS.
CLASS lcl_clas IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA lv_int TYPE i.
  LOOP AT lcl_clas=>run( ) INTO lv_int.
  ENDLOOP.
ENDFORM.`;

    const expected = `
CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    TYPES ty_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    CLASS-METHODS run RETURNING VALUE(tab) TYPE ty_tab.
ENDCLASS.
CLASS lcl_clas IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA lv_int TYPE i.
  DATA(temp1) = lcl_clas=>run( ).
  LOOP AT temp1 INTO lv_int.
  ENDLOOP.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("APPEND VALUE #", async () => {
    const abap = `
FORM bar.
  TYPES: BEGIN OF ty_stru,
           field TYPE i,
           field2 TYPE i,
         END OF ty_stru.
  TYPES ty_tab TYPE STANDARD TABLE OF ty_stru WITH DEFAULT KEY.
  DATA tab TYPE ty_tab.
  APPEND VALUE #( field = 1 field2 = 2 ) TO tab.
ENDFORM.`;

    const expected = `
FORM bar.
  TYPES: BEGIN OF ty_stru,
           field TYPE i,
           field2 TYPE i,
         END OF ty_stru.
  TYPES ty_tab TYPE STANDARD TABLE OF ty_stru WITH DEFAULT KEY.
  DATA tab TYPE ty_tab.
  DATA temp1 TYPE ty_stru.
  CLEAR temp1.
  temp1-field = 1.
  temp1-field2 = 2.
  APPEND temp1 TO tab.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("READ TABLE REFERENCE INTO DATA(), generically typed table", async () => {
    const abap = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  READ TABLE <tab> INDEX 1 REFERENCE INTO DATA(row).
ENDFORM.`;
    const expected = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  DATA row TYPE REF TO data.
  READ TABLE <tab> INDEX 1 REFERENCE INTO row.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("APPEND INITIAL LINE REFERENCE INTO DATA(), generically typed table", async () => {
    const abap = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  APPEND INITIAL LINE TO <tab> REFERENCE INTO DATA(row).
ENDFORM.`;
    const expected = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  DATA row TYPE REF TO data.
  APPEND INITIAL LINE TO <tab> REFERENCE INTO row.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("INSERT INITIAL LINE REFERENCE INTO DATA(), generically typed table", async () => {
    const abap = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE ANY TABLE.
  INSERT INITIAL LINE INTO TABLE <tab> REFERENCE INTO DATA(row).
ENDFORM.`;
    const expected = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE ANY TABLE.
  DATA row TYPE REF TO data.
  INSERT INITIAL LINE INTO TABLE <tab> REFERENCE INTO row.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("READ TABLE REFERENCE INTO DATA(), table with a row type, the reference is typed as before", async () => {
    const abap = `FORM bar.
  DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  READ TABLE tab INDEX 1 REFERENCE INTO DATA(row).
ENDFORM.`;
    const expected = `FORM bar.
  DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA row TYPE REF TO i.
  READ TABLE tab INDEX 1 REFERENCE INTO row.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("LOOP REFERENCE INTO DATA(), generically typed table, no LIKE LINE OF", async () => {
    const abap = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  LOOP AT <tab> REFERENCE INTO DATA(row).
  ENDLOOP.
ENDFORM.`;
    const expected = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  DATA row TYPE REF TO data.
  LOOP AT <tab> REFERENCE INTO row.
  ENDLOOP.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("APPEND INITIAL LINE ASSIGNING FIELD-SYMBOL(), generically typed table, no LIKE LINE OF", async () => {
    const abap = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  APPEND INITIAL LINE TO <tab> ASSIGNING FIELD-SYMBOL(<row>).
ENDFORM.`;
    const expected = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  FIELD-SYMBOLS <row> TYPE any.
  APPEND INITIAL LINE TO <tab> ASSIGNING <row>.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("LOOP REFERENCE INTO DATA()", async () => {
    const abap = `
    DATA table TYPE STANDARD TABLE OF string.
    LOOP AT table REFERENCE INTO DATA(inline).
    ENDLOOP.`;

    const expected = `
    DATA table TYPE STANDARD TABLE OF string.
    DATA temp1 LIKE LINE OF table.
    DATA inline LIKE REF TO temp1.
    LOOP AT table REFERENCE INTO inline.
    ENDLOOP.`;

    testFix(abap, expected);
  });

  it("inline copy of table", async () => {
    const abap = `
    DATA txt_table TYPE STANDARD TABLE OF string.
    DATA(inline_txt_table) = txt_table.`;

    const expected = `
    DATA txt_table TYPE STANDARD TABLE OF string.
    DATA inline_txt_table LIKE txt_table.
    inline_txt_table = txt_table.`;

    testFix(abap, expected);
  });

  it("inline copy of table, structured", async () => {
    const abap = `
TYPES: BEGIN OF ty_struct,
  num TYPE i,
  txt TYPE string,
END OF ty_struct.
DATA struct_table TYPE STANDARD TABLE OF ty_struct WITH DEFAULT KEY.
DATA(inline_struct_table) = struct_table.`;

    const expected = `
TYPES: BEGIN OF ty_struct,
  num TYPE i,
  txt TYPE string,
END OF ty_struct.
DATA struct_table TYPE STANDARD TABLE OF ty_struct WITH DEFAULT KEY.
DATA inline_struct_table LIKE struct_table.
inline_struct_table = struct_table.`;

    testFix(abap, expected);
  });

  it("xsdbool", async () => {
    const abap = `
  DATA foo TYPE abap_bool.
  foo = xsdbool( 1 = 2 ).`;

    const expected = `
  DATA foo TYPE abap_bool.
  foo = CONV xsdboolean( boolc( 1 = 2 ) ).`;

    testFix(abap, expected);
  });

  it("xsdbool, another", async () => {
    const abap = `
  DATA foo TYPE abap_bool.
  DATA moo TYPE i.
  foo = xsdbool( moo = 2 ).
  DATA sdf TYPE i.
  sdf = 2.`;

    const expected = `
  DATA foo TYPE abap_bool.
  DATA moo TYPE i.
  foo = CONV xsdboolean( boolc( moo = 2 ) ).
  DATA sdf TYPE i.
  sdf = 2.`;

    testFix(abap, expected);
  });

  it("xsdbool, no downport on open", async () => {
    const abap = `
  DATA foo TYPE abap_bool.
  DATA moo TYPE i.
  foo = xsdbool( moo = 2 ).`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("open, no downport of RAISE EXCEPTION NEW", async () => {
    const abap = `RAISE EXCEPTION NEW zcx_foobar( ).`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("xsdbool, nested in source", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS
      check_input
        IMPORTING val        TYPE any
        RETURNING VALUE(sdf) TYPE abap_bool.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD check_input.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_xsdbool TYPE abap_bool.
  lv_xsdbool = lcl=>check_input( xsdbool( 1 = 1 ) ).`;

    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS
      check_input
        IMPORTING val        TYPE any
        RETURNING VALUE(sdf) TYPE abap_bool.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD check_input.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_xsdbool TYPE abap_bool.
  lv_xsdbool = lcl=>check_input( CONV xsdboolean( boolc( 1 = 1 ) ) ).`;

    testFix(abap, expected);
  });

  it("xsdbool, alone", async () => {
    const abap = `
  DATA foo TYPE abap_bool.
  DATA moo TYPE i.
  foo = xsdbool( moo = 2 ).`;

    const expected = `
  DATA foo TYPE abap_bool.
  DATA moo TYPE i.
  foo = CONV xsdboolean( boolc( moo = 2 ) ).`;

    testFix(abap, expected);
  });

  it("xsdbool, long condition", async () => {
    const abap = `
DATA result TYPE abap_bool.
result = xsdbool( 'a' = cl_abap_typedescr=>typekind_int OR
  'a' = cl_abap_typedescr=>typekind_int1 OR 'a' = cl_abap_typedescr=>typekind_int2 OR
  'a' = cl_abap_typedescr=>typekind_int8 ).`;

    const expected = `
DATA result TYPE abap_bool.
result = CONV xsdboolean( boolc( 'a' = cl_abap_typedescr=>typekind_int OR
  'a' = cl_abap_typedescr=>typekind_int1 OR 'a' = cl_abap_typedescr=>typekind_int2 OR
  'a' = cl_abap_typedescr=>typekind_int8 ) ).`;

    testFix(abap, expected);
  });

  it("xsdbool, a long multi-line condition keeps its line breaks, no line over 255 characters", async () => {
    const abap = `
DATA lv_first_value_with_a_long_name TYPE string.
DATA lv_second_value_with_a_long_name TYPE string.
DATA lv_third_value_with_a_long_name TYPE string.
DATA lv_flag TYPE abap_bool.
lv_flag = xsdbool( lv_first_value_with_a_long_name IS NOT INITIAL AND lv_second_value_with_a_long_name IS NOT INITIAL
  AND lv_third_value_with_a_long_name IS NOT INITIAL AND lv_first_value_with_a_long_name <> lv_second_value_with_a_long_name
  AND lv_second_value_with_a_long_name <> lv_third_value_with_a_long_name ).`;

    const expected = `
DATA lv_first_value_with_a_long_name TYPE string.
DATA lv_second_value_with_a_long_name TYPE string.
DATA lv_third_value_with_a_long_name TYPE string.
DATA lv_flag TYPE abap_bool.
DATA temp1 TYPE xsdboolean.
temp1 = boolc( lv_first_value_with_a_long_name IS NOT INITIAL AND lv_second_value_with_a_long_name IS NOT INITIAL
  AND lv_third_value_with_a_long_name IS NOT INITIAL AND lv_first_value_with_a_long_name <> lv_second_value_with_a_long_name
  AND lv_second_value_with_a_long_name <> lv_third_value_with_a_long_name ).
lv_flag = temp1.`;

    testFixAll(abap, expected);
    expect(expected.split("\n").every(l => l.length <= 255)).to.equal(true);
  });

  it("COND, a multi-line && in the result keeps its line breaks, no line over 255 characters", async () => {
    const abap = `
DATA lv_first_value_with_a_long_name TYPE string.
DATA lv_second_value_with_a_long_name TYPE string.
DATA lv_flag TYPE abap_bool.
DATA lv_text TYPE string.
lv_text = COND #( WHEN lv_flag = abap_true
                  THEN lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name && \` - \`
                       && lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name && \` - \`
                       && lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name ).`;

    const expected = `
DATA lv_first_value_with_a_long_name TYPE string.
DATA lv_second_value_with_a_long_name TYPE string.
DATA lv_flag TYPE abap_bool.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
IF lv_flag = abap_true.
  temp1 = lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name && \` - \`
                       && lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name && \` - \`
                       && lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name.
ELSE.
  CLEAR temp1.
ENDIF.
lv_text = temp1.`;

    testFixAll(abap, expected);
    expect(expected.split("\n").every(l => l.length <= 255)).to.equal(true);
  });

  it("SWITCH, a multi-line && in the result keeps its line breaks, no line over 255 characters", async () => {
    const abap = `
DATA lv_first_value_with_a_long_name TYPE string.
DATA lv_second_value_with_a_long_name TYPE string.
DATA lv_event TYPE string.
DATA lv_text TYPE string.
lv_text = SWITCH #( lv_event
                    WHEN \`A\`
                    THEN lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name && \` - \`
                         && lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name && \` - \`
                         && lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name
                    ELSE \`x\` ).`;

    const expected = `
DATA lv_first_value_with_a_long_name TYPE string.
DATA lv_second_value_with_a_long_name TYPE string.
DATA lv_event TYPE string.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
CASE lv_event.
  WHEN \`A\`.
    temp1 = lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name && \` - \`
                         && lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name && \` - \`
                         && lv_first_value_with_a_long_name && \` - \` && lv_second_value_with_a_long_name.
  WHEN OTHERS.
    temp1 = \`x\`.
ENDCASE.
lv_text = temp1.`;

    testFixAll(abap, expected);
    expect(expected.split("\n").every(l => l.length <= 255)).to.equal(true);
  });

  it("SWITCH, the operand and a WHEN value over several lines keep their line breaks", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_b TYPE string.
DATA lv_text TYPE string.
lv_text = SWITCH #( lv_a
                      && lv_b
                    WHEN lv_a
                      && \`1\` THEN \`x\` ).`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_b TYPE string.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
CASE lv_a
                      && lv_b.
  WHEN lv_a
                      && \`1\`.
    temp1 = \`x\`.
ENDCASE.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  for (const [name, expression, condition, end] of [
    ["SWITCH", "SWITCH i( lv_a WHEN 1", "CASE lv_a.\n  WHEN 1.\n    ", "\nENDCASE."],
    ["COND", "COND i( WHEN lv_a = 1", "IF lv_a = 1.\n  ", "\nELSE.\n  CLEAR temp1.\nENDIF."],
  ]) {
    it(name + ", a result line starting with * does not become a comment", async () => {
      const abap = `
DATA lv_a TYPE i.
DATA lv_b TYPE i.
lv_b = ${expression} THEN lv_a
  * 2 ).`;

      const expected = `
DATA lv_a TYPE i.
DATA lv_b TYPE i.
DATA temp1 TYPE i.
${condition}temp1 = lv_a
  * 2.${end}
lv_b = temp1.`;

      testFixAll(abap, expected);
    });
  }

  it("SWITCH, LET in front of the operand", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
lv_text = SWITCH string( LET lv_x = lv_a IN lv_a WHEN \`A\` THEN lv_x ).`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
DATA lv_x TYPE string.
lv_x = lv_a.
CASE lv_a.
  WHEN \`A\`.
    temp1 = lv_x.
ENDCASE.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  it("SWITCH, LET with two variables, the second uses the first", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
lv_text = SWITCH string( LET lv_x = lv_a lv_y = lv_x && \`1\` IN lv_y WHEN \`A\` THEN lv_x ELSE lv_y ).`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
DATA lv_x TYPE string.
lv_x = lv_a.
DATA lv_y TYPE string.
lv_y = lv_x && \`1\`.
CASE lv_y.
  WHEN \`A\`.
    temp1 = lv_x.
  WHEN OTHERS.
    temp1 = lv_y.
ENDCASE.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  it("SWITCH, LET, the type is inferred", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
lv_text = SWITCH #( LET lv_x = lv_n IN lv_x WHEN 1 THEN \`1\` ELSE |{ lv_x }| ).`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
DATA lv_x TYPE i.
lv_x = lv_n.
CASE lv_x.
  WHEN 1.
    temp1 = \`1\`.
  WHEN OTHERS.
    temp1 = |{ lv_x }|.
ENDCASE.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  it("SWITCH, LET in front of a result", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
lv_text = SWITCH string( lv_a WHEN \`A\` THEN LET lv_x = lv_a IN lv_x WHEN \`B\` OR \`C\` THEN \`2\` ELSE LET lv_y = lv_a IN lv_y ).`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_n TYPE i.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
CASE lv_a.
  WHEN \`A\`.
    DATA lv_x TYPE string.
    lv_x = lv_a.
    temp1 = lv_x.
  WHEN \`B\` OR \`C\`.
    temp1 = \`2\`.
  WHEN OTHERS.
    DATA lv_y TYPE string.
    lv_y = lv_a.
    temp1 = lv_y.
ENDCASE.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  it("COND, a condition over several lines keeps its line breaks", async () => {
    const abap = `
DATA lv_a TYPE i.
DATA lv_b TYPE i.
DATA lv_text TYPE string.
lv_text = COND #( WHEN lv_a = 1
                    AND lv_b = 2 THEN \`x\` ).`;

    const expected = `
DATA lv_a TYPE i.
DATA lv_b TYPE i.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
IF lv_a = 1
                    AND lv_b = 2.
  temp1 = \`x\`.
ELSE.
  CLEAR temp1.
ENDIF.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  it("xsdbool, first operand of &&, only the call is replaced", async () => {
    const abap = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
lv_s = xsdbool( lv_a = 1 ) && \`x\`.`;

    const expected = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
lv_s = CONV xsdboolean( boolc( lv_a = 1 ) ) && \`x\`.`;

    testFix(abap, expected);
  });

  it("xsdbool, first operand of &&, typed helper variable", async () => {
    const abap = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
lv_s = xsdbool( lv_a = 1 ) && \`x\`.`;

    const expected = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
DATA temp1 TYPE xsdboolean.
temp1 = boolc( lv_a = 1 ).
lv_s = temp1 && \`x\`.`;

    testFixAll(abap, expected);
  });

  it("xsdbool, both operands of +", async () => {
    const abap = `
DATA lv_a TYPE i.
DATA lv_cnt TYPE i.
lv_cnt = xsdbool( lv_a = 1 ) + xsdbool( lv_a = 2 ).`;

    const expected = `
DATA lv_a TYPE i.
DATA lv_cnt TYPE i.
DATA temp1 TYPE xsdboolean.
temp1 = boolc( lv_a = 1 ).
DATA temp2 TYPE xsdboolean.
temp2 = boolc( lv_a = 2 ).
lv_cnt = temp1 + temp2.`;

    testFixAll(abap, expected);
  });

  it("xsdbool, first, middle and last operand of &&", async () => {
    const abap = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
lv_s = xsdbool( lv_a = 1 ) && xsdbool( lv_a = 2 ) && xsdbool( lv_a = 3 ).`;

    const expected = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
DATA temp1 TYPE xsdboolean.
temp1 = boolc( lv_a = 1 ).
DATA temp2 TYPE xsdboolean.
temp2 = boolc( lv_a = 2 ).
DATA temp3 TYPE xsdboolean.
temp3 = boolc( lv_a = 3 ).
lv_s = temp1 && temp2 && temp3.`;

    testFixAll(abap, expected);
  });

  it("xsdbool, first operand in IF, string template and actual parameter", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take
      IMPORTING val        TYPE clike
      RETURNING VALUE(ret) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_a TYPE i.
  DATA lv_s TYPE string.
  IF xsdbool( lv_a = 1 ) && \`x\` = \`Xx\`.
  ENDIF.
  lv_s = |{ xsdbool( lv_a = 1 ) && \`x\` }|.
  lv_s = lcl=>take( xsdbool( lv_a = 1 ) && \`x\` ).`;

    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take
      IMPORTING val        TYPE clike
      RETURNING VALUE(ret) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_a TYPE i.
  DATA lv_s TYPE string.
  DATA temp1 TYPE xsdboolean.
  temp1 = boolc( lv_a = 1 ).
  IF temp1 && \`x\` = \`Xx\`.
  ENDIF.
  DATA temp2 TYPE xsdboolean.
  temp2 = boolc( lv_a = 1 ).
  lv_s = |{ temp2 && \`x\` }|.
  DATA temp3 TYPE xsdboolean.
  temp3 = boolc( lv_a = 1 ).
  lv_s = lcl=>take( temp3 && \`x\` ).`;

    testFixAll(abap, expected);
  });

  it("xsdbool, nested in the condition of a first operand", async () => {
    const abap = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
lv_s = xsdbool( xsdbool( lv_a = 1 ) && \`x\` = \`Xx\` ) && \`y\`.`;

    const expected = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
DATA temp1 TYPE xsdboolean.
DATA temp2 TYPE xsdboolean.
temp2 = boolc( lv_a = 1 ).
temp1 = boolc( temp2 && \`x\` = \`Xx\` ).
lv_s = temp1 && \`y\`.`;

    testFixAll(abap, expected);
  });

  it("xsdbool, second operand, unchanged behaviour", async () => {
    const abap = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
lv_s = \`a\` && xsdbool( lv_a = 1 ).`;

    const expected = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
lv_s = \`a\` && CONV xsdboolean( boolc( lv_a = 1 ) ).`;

    testFix(abap, expected);
  });

  it("xsdbool, comparison in IF and string template, unchanged behaviour", async () => {
    const abap = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
IF xsdbool( lv_a = 1 ) = abap_true.
ENDIF.
lv_s = |{ xsdbool( lv_a = 1 ) }|.`;

    const expected = `
DATA lv_a TYPE i.
DATA lv_s TYPE string.
IF CONV xsdboolean( boolc( lv_a = 1 ) ) = abap_true.
ENDIF.
lv_s = |{ CONV xsdboolean( boolc( lv_a = 1 ) ) }|.`;

    testFix(abap, expected, undefined, 2);
  });

  it("xsdbool, method of the class named xsdbool as first operand, no downport", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS xsdbool
      IMPORTING val        TYPE i
      RETURNING VALUE(ret) TYPE string.
    CLASS-METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD xsdbool.
  ENDMETHOD.
  METHOD run.
    DATA lv_s TYPE string.
    lv_s = xsdbool( 2 ) && \`x\`.
    lv_s = lcl=>xsdbool( 2 ) && \`x\`.
  ENDMETHOD.
ENDCLASS.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("VALUE #( ) for a parameter typed REF TO object", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING app TYPE REF TO object RETURNING VALUE(result) TYPE i.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
  METHOD run.
    DATA lv_count TYPE i.
    lv_count = take( app = VALUE #( ) ).
  ENDMETHOD.
ENDCLASS.`;

    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING app TYPE REF TO object RETURNING VALUE(result) TYPE i.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
  METHOD run.
    DATA lv_count TYPE i.
    DATA temp1 TYPE REF TO object.
    CLEAR temp1.
    lv_count = take( app = temp1 ).
  ENDMETHOD.
ENDCLASS.`;

    testFixAll(abap, expected);
  });

  it("VALUE #( ) for a parameter typed REF TO data, next to a table", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_names TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    CLASS-METHODS take IMPORTING ref TYPE REF TO data names TYPE ty_names RETURNING VALUE(result) TYPE i.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
  METHOD run.
    DATA lv_count TYPE i.
    lv_count = take( ref = VALUE #( ) names = VALUE #( ( \`A\` ) ) ).
  ENDMETHOD.
ENDCLASS.`;

    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_names TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    CLASS-METHODS take IMPORTING ref TYPE REF TO data names TYPE ty_names RETURNING VALUE(result) TYPE i.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
  METHOD run.
    DATA lv_count TYPE i.
    DATA temp1 TYPE REF TO data.
    CLEAR temp1.
    DATA temp2 TYPE lcl=>ty_names.
    CLEAR temp2.
    INSERT \`A\` INTO TABLE temp2.
    lv_count = take( ref = temp1 names = temp2 ).
  ENDMETHOD.
ENDCLASS.`;

    testFixAll(abap, expected);
  });

  it("VALUE #( ) for a parameter typed REF TO a class, unchanged", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING app TYPE REF TO lcl RETURNING VALUE(result) TYPE i.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
  METHOD run.
    DATA lv_count TYPE i.
    lv_count = take( app = VALUE #( ) ).
  ENDMETHOD.
ENDCLASS.`;

    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING app TYPE REF TO lcl RETURNING VALUE(result) TYPE i.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
  METHOD run.
    DATA lv_count TYPE i.
    DATA temp1 TYPE REF TO lcl.
    CLEAR temp1.
    lv_count = take( app = temp1 ).
  ENDMETHOD.
ENDCLASS.`;

    testFixAll(abap, expected);
  });

  it("VALUE appending to table", async () => {
    const abap = `
TYPES: BEGIN OF ty_hash,
         word  TYPE i,
         shift TYPE i,
       END OF ty_hash.
TYPES ty_tab TYPE STANDARD TABLE OF ty_hash WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
tab = VALUE #( ( word = 0 shift = 3 ) ( word = 4 shift = 5 ) ).`;

    const expected = `
TYPES: BEGIN OF ty_hash,
         word  TYPE i,
         shift TYPE i,
       END OF ty_hash.
TYPES ty_tab TYPE STANDARD TABLE OF ty_hash WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
DATA temp2 LIKE LINE OF temp1.
temp2-word = 0.
temp2-shift = 3.
INSERT temp2 INTO TABLE temp1.
temp2-word = 4.
temp2-shift = 5.
INSERT temp2 INTO TABLE temp1.
tab = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE appending to table, voided type", async () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
tab = VALUE #( ( word = 0 shift = 3 ) ( word = 4 shift = 5 ) ).`;

    const expected = `
TYPES ty_tab TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
DATA temp2 LIKE LINE OF temp1.
temp2-word = 0.
temp2-shift = 3.
INSERT temp2 INTO TABLE temp1.
temp2-word = 4.
temp2-shift = 5.
INSERT temp2 INTO TABLE temp1.
tab = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE appending to table, top level, no qualified name", async () => {
    const abap = `
DATA tab TYPE RANGE OF i.
tab = VALUE #( ( low = 0 ) ).`;

    const expected = `
DATA tab TYPE RANGE OF i.
DATA temp1 LIKE tab.
CLEAR temp1.
DATA temp2 LIKE LINE OF temp1.
temp2-low = 0.
INSERT temp2 INTO TABLE temp1.
tab = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE appending simple value to table", async () => {
    const abap = `
TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA(sdf) = VALUE ty( ( 1 ) ( 2 ) ).`;

    const expected = `
TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA temp1 TYPE ty.
CLEAR temp1.
INSERT 1 INTO TABLE temp1.
INSERT 2 INTO TABLE temp1.
DATA(sdf) = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE text literal rows, assigned to the work area, the result has no syntax error in 702", async () => {
    const abap = `
TYPES c5 TYPE c LENGTH 5.
DATA t2 TYPE STANDARD TABLE OF c5 WITH DEFAULT KEY.
t2 = VALUE #( ( 'abc' ) ( 'de' ) ).`;

    const expected = `
TYPES c5 TYPE c LENGTH 5.
DATA t2 TYPE STANDARD TABLE OF c5 WITH DEFAULT KEY.
DATA temp1 LIKE t2.
CLEAR temp1.
DATA temp2 LIKE LINE OF temp1.
temp2 = 'abc'.
INSERT temp2 INTO TABLE temp1.
temp2 = 'de'.
INSERT temp2 INTO TABLE temp1.
t2 = temp1.`;

    testFix(abap, expected);

    // INSERT 'abc' INTO TABLE temp1 is "Types not compatible", the literal is c LENGTH 3
    const reg = new Registry(buildConfig(Version.v702)).addFile(new MemoryFile("zdownport.prog.abap", expected)).parse();
    for (const rule of [new CheckSyntax(), new ParserError()]) {
      const issues = rule.initialize(reg).run(reg.getFirstObject()!);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    }
  });

  it("VALUE text literal row into a table of strings", async () => {
    const abap = `
DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
result = VALUE #( ( 'abc' ) ).`;

    const expected = `
DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA temp1 LIKE result.
CLEAR temp1.
DATA temp2 LIKE LINE OF temp1.
temp2 = 'abc'.
INSERT temp2 INTO TABLE temp1.
result = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE text literal row followed by an empty row, the work area is cleared", async () => {
    const abap = `
TYPES c5 TYPE c LENGTH 5.
DATA t2 TYPE STANDARD TABLE OF c5 WITH DEFAULT KEY.
t2 = VALUE #( ( 'abc' ) ( ) ).`;

    const expected = `
TYPES c5 TYPE c LENGTH 5.
DATA t2 TYPE STANDARD TABLE OF c5 WITH DEFAULT KEY.
DATA temp1 LIKE t2.
CLEAR temp1.
DATA temp2 LIKE LINE OF temp1.
temp2 = 'abc'.
INSERT temp2 INTO TABLE temp1.
CLEAR temp2.
INSERT temp2 INTO TABLE temp1.
t2 = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE string literal and variable rows, unchanged", async () => {
    const abap = `
DATA str TYPE string.
DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
result = VALUE #( ( \`abc\` ) ( str ) ).`;

    const expected = `
DATA str TYPE string.
DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA temp1 LIKE result.
CLEAR temp1.
INSERT \`abc\` INTO TABLE temp1.
INSERT str INTO TABLE temp1.
result = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE with LET", async () => {
    const abap = `
TYPES: BEGIN OF params,
         foo TYPE i,
       END OF params.
DATA(parameters) = VALUE params(
  LET distance = 10 IN
  foo = distance ).`;

    const expected = `
TYPES: BEGIN OF params,
         foo TYPE i,
       END OF params.
DATA temp1 TYPE params.
CLEAR temp1.
DATA distance TYPE i.
distance = 10.
temp1-foo = distance.
DATA(parameters) = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE with multiple LET", async () => {
    const abap = `
TYPES: BEGIN OF params,
         foo TYPE i,
       END OF params.
DATA(parameters) = VALUE params(
  LET distance = 10
  rotation = 25 IN
  foo = distance ).`;

    const expected = `
TYPES: BEGIN OF params,
         foo TYPE i,
       END OF params.
DATA temp1 TYPE params.
CLEAR temp1.
DATA distance TYPE i.
distance = 10.
DATA rotation TYPE i.
rotation = 25.
temp1-foo = distance.
DATA(parameters) = temp1.`;

    testFix(abap, expected);
  });

  it("downport, generic field symbol types", async () => {
    const issues = await findIssues(`
  FIELD-SYMBOLS <tab> TYPE ANY TABLE.
  LOOP AT <tab> ASSIGNING FIELD-SYMBOL(<fs>).
  ENDLOOP.`);
    expect(issues.length).to.equal(1);
  });

  it("downport, append #, with ddic table type", async () => {
    const abap = `FORM bar.
  DATA tab TYPE ztab.
  APPEND VALUE #( msg = sy-msgv1 ) TO tab.
ENDFORM.`;
    const expected = `FORM bar.
  DATA tab TYPE ztab.
  DATA temp1 TYPE zrow.
  CLEAR temp1.
  temp1-msg = sy-msgv1.
  APPEND temp1 TO tab.
ENDFORM.`;

    const zrow = new MemoryFile("zrow.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZROW</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>row</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>MSG</FIELDNAME>
     <ROLLNAME>MSGV1</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);

    const ztab = new MemoryFile("ztab.ttyp.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>ZTAB</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <ROWTYPE>ZROW</ROWTYPE>
    <ROWKIND>S</ROWKIND>
    <DATATYPE>STRU</DATATYPE>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
    <DDTEXT>tab</DDTEXT>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`);

    testFix(abap, expected, [ztab, zrow]);
  });

  it("Outline, even though its voided", async () => {
    const abap = `
  DATA temp1 TYPE voided.
  DATA(ls_msg) = temp1.`;

    const expected = `
  DATA temp1 TYPE voided.
  DATA ls_msg LIKE temp1.
  ls_msg = temp1.`;

    testFix(abap, expected);
  });

  it("Table expression, by index", async () => {
    const abap = `FORM bar.
  rv_lognumber = lt_lognumbers[ 1 ]-lognumber.
ENDFORM.`;

    const expected = `FORM bar.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_lognumbers.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_lognumbers INDEX 1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  rv_lognumber = <temp1>-lognumber.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT SINGLE, outline @DATA, basic", async () => {
    const abap = `FORM bar.
  SELECT SINGLE werks, bwkey FROM t001w INTO @DATA(ls_t001w) WHERE werks = '123'.
ENDFORM.`;

    const expected = `FORM bar.
  DATA: BEGIN OF ls_t001w,
          werks TYPE t001w-werks,
          bwkey TYPE t001w-bwkey,
        END OF ls_t001w.
  SELECT SINGLE werks, bwkey FROM t001w INTO @ls_t001w WHERE werks = '123'.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT, outline @DATA, table", async () => {
    const abap = `FORM bar.
  SELECT werks, bwkey FROM t001w INTO TABLE @DATA(lt_t001w).
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF temp1,
          werks TYPE t001w-werks,
          bwkey TYPE t001w-bwkey,
        END OF temp1.
  DATA lt_t001w TYPE STANDARD TABLE OF temp1 WITH DEFAULT KEY.
  SELECT werks, bwkey FROM t001w INTO TABLE @lt_t001w.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT star, outline @DATA, table", async () => {
    const abap = `FORM bar.
  SELECT * FROM t001w INTO TABLE @DATA(lt_t001w).
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_t001w TYPE STANDARD TABLE OF t001w WITH DEFAULT KEY.
  SELECT * FROM t001w INTO TABLE @lt_t001w.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT, basic remove comma and @", async () => {
    const abap = `FORM bar.
  DATA: BEGIN OF ls_t001w,
          werks TYPE t001w-werks,
          bwkey TYPE t001w-bwkey,
        END OF ls_t001w.
  SELECT SINGLE werks, bwkey FROM t001w INTO @ls_t001w WHERE werks = '123'.
ENDFORM.`;

    const expected = `FORM bar.
  DATA: BEGIN OF ls_t001w,
          werks TYPE t001w-werks,
          bwkey TYPE t001w-bwkey,
        END OF ls_t001w.
  SELECT SINGLE werks bwkey FROM t001w INTO ls_t001w WHERE werks = '123'.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT, basic remove comma and @, ok in open abap", async () => {
    const abap = `FORM bar.
  DATA: BEGIN OF ls_t001w,
          werks TYPE t001w-werks,
          bwkey TYPE t001w-bwkey,
        END OF ls_t001w.
  SELECT SINGLE werks, bwkey FROM t001w INTO @ls_t001w WHERE werks = '123'.
ENDFORM.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  describe("newer syntax supported by open-abap stays", () => {
    const supported = [
      `SELECT id FROM zorder WHERE status = 'A' INTO TABLE @DATA(lt_a).`,
      `SELECT id FROM zorder WHERE status IS INITIAL INTO TABLE @DATA(lt_a).`,
      `SELECT status, SUM( qty1 + qty2 ) AS total FROM zorder GROUP BY status INTO TABLE @DATA(lt_a).`,
      `SELECT Id, \\_Status-Descr FROM ZI_Order WHERE \\_Status-Status = 'A' INTO TABLE @DATA(lt_a).`,
      `SELECT SINGLE FROM ZI_Order FIELDS \\_Status-Descr WHERE Id = '1' INTO @DATA(lv_a).`,
      `SELECT Status FROM ZI_Order\\_Status AS s INTO TABLE @DATA(lt_a).`,
      `SELECT id FROM zorder ORDER BY id INTO TABLE @DATA(lt_a) UP TO @lv_top ROWS OFFSET @lv_skip.`,
      `SELECT id FROM zorder ORDER BY id INTO TABLE @DATA(lt_a) OFFSET @lv_skip UP TO @lv_top ROWS.`,
      `SELECT Id FROM ZI_Order WITH PRIVILEGED ACCESS WHERE Status = 'A' INTO TABLE @DATA(lt_a).`,
      `RAISE EXCEPTION TYPE lcx_error USING MESSAGE.`,
      `DATA(lt_t) = CORRESPONDING tt_t( lt_s DISCARDING DUPLICATES MAPPING k = a ).`,
      `lt_t = CORRESPONDING #( BASE ( lt_t ) lt_s MAPPING b = DEFAULT 'C' ).`,
      `SELECT * FROM zorder USING ALL CLIENTS WHERE status = 'A' INTO TABLE @DATA(lt_a).`,
      `WITH +a AS ( SELECT id, status FROM zorder ) SELECT id FROM +a WHERE status = 'A' INTO TABLE @DATA(lt_a).`,
      `CLASS-METHODS calc FOR SCALAR FUNCTION zsf_calc.`,
    ];
    for (const abap of supported) {
      it(abap, async () => {
        const issues = await findIssues(abap, Version.OpenABAP);
        expect(issues.map(i => i.getMessage())).to.deep.equal([]);
      });
    }
  });

  it("SELECT, INTO after WHERE is still moved for 702", async () => {
    const abap = `SELECT id FROM zorder INTO TABLE lt_a WHERE status = 'A'.
SELECT id FROM zorder WHERE status = 'A' INTO TABLE lt_a.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal(["SQL, move INTO"]);
  });

  it("SELECT, single field into @DATA", async () => {
    const abap = `FORM bar.
  SELECT SINGLE field FROM tab INTO @DATA(bar).
ENDFORM.`;

    const expected = `FORM bar.
  DATA bar TYPE tab-field.
  SELECT SINGLE field FROM tab INTO @bar.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("Outline, via type inference", async () => {
    const abap = `DATA mv_hex TYPE xstring.
DATA(lv_topbit) = mv_hex(1) MOD 128.`;

    const expected = `DATA mv_hex TYPE xstring.
DATA lv_topbit TYPE i.
lv_topbit = mv_hex(1) MOD 128.`;

    testFix(abap, expected);
  });

  it("Outline, field chain with length", async () => {
    const abap = `DATA mv_hex TYPE xstring.
DATA(lv_topbit) = mv_hex(1).`;

    const expected = `DATA mv_hex TYPE xstring.
DATA lv_topbit TYPE xstring.
lv_topbit = mv_hex(1).`;

    testFix(abap, expected);
  });

  it("Outline, field chain with offset", async () => {
    const abap = `DATA mv_hex TYPE xstring.
DATA(lv_topbit) = mv_hex+1.`;

    const expected = `DATA mv_hex TYPE xstring.
DATA lv_topbit TYPE xstring.
lv_topbit = mv_hex+1.`;

    testFix(abap, expected);
  });

  it("downport, ALPHA = IN", async () => {
    const abap = `asdf = |{ ls_line-no ALPHA = IN }|.`;

    const expected = `DATA temp1 TYPE string.
CALL FUNCTION 'CONVERSION_EXIT_ALPHA_INPUT'
  EXPORTING
    input  = ls_line-no
  IMPORTING
    output = temp1.
asdf = |{ temp1 }|.`;

    testFix(abap, expected);
  });

  it("downport, ALPHA = OUT", async () => {
    const abap = `DATA iv_in TYPE matnr.
DATA rv_out TYPE string.
rv_out = condense( |{ iv_in ALPHA = OUT }| ).`;

    const expected = `DATA iv_in TYPE matnr.
DATA rv_out TYPE string.
DATA temp1 TYPE string.
CALL FUNCTION 'CONVERSION_EXIT_ALPHA_OUTPUT'
  EXPORTING
    input  = iv_in
  IMPORTING
    output = temp1.
rv_out = condense( |{ temp1 }| ).`;

    testFix(abap, expected);
  });

  it("downport, ALPHA = IN with a literal WIDTH", async () => {
    const abap = `DATA lv_value TYPE string.
DATA rv_result TYPE string.
rv_result = |{ lv_value ALPHA = IN WIDTH = 10 }|.`;

    const expected = `DATA lv_value TYPE string.
DATA rv_result TYPE string.
DATA temp1 TYPE c LENGTH 10.
CALL FUNCTION 'CONVERSION_EXIT_ALPHA_INPUT'
  EXPORTING
    input  = lv_value
  IMPORTING
    output = temp1.
rv_result = |{ temp1 WIDTH = 10 }|.`;

    testFix(abap, expected);
  });

  it("downport, WIDTH before ALPHA = IN", async () => {
    const abap = `DATA lv_value TYPE string.
DATA rv_result TYPE string.
rv_result = |{ lv_value WIDTH = 18 ALPHA = IN }|.`;

    const expected = `DATA lv_value TYPE string.
DATA rv_result TYPE string.
DATA temp1 TYPE c LENGTH 18.
CALL FUNCTION 'CONVERSION_EXIT_ALPHA_INPUT'
  EXPORTING
    input  = lv_value
  IMPORTING
    output = temp1.
rv_result = |{ temp1 WIDTH = 18 }|.`;

    testFix(abap, expected);
  });

  it("downport, ALPHA = OUT with a variable WIDTH", async () => {
    const abap = `DATA lv_value TYPE string.
DATA lv_length TYPE i.
DATA rv_result TYPE string.
rv_result = |{ lv_value ALPHA = OUT WIDTH = lv_length }|.`;

    const expected = `DATA lv_value TYPE string.
DATA lv_length TYPE i.
DATA rv_result TYPE string.
DATA temp1 TYPE string.
CALL FUNCTION 'CONVERSION_EXIT_ALPHA_OUTPUT'
  EXPORTING
    input  = lv_value
  IMPORTING
    output = temp1.
rv_result = |{ temp1 WIDTH = lv_length }|.`;

    testFix(abap, expected);
  });

  it("downport, ALPHA = IN with a variable WIDTH is not lowered", async () => {
    const abap = `DATA lv_value TYPE string.
DATA iv_length TYPE i.
DATA rv_result TYPE string.
rv_result = |{ lv_value ALPHA = IN WIDTH = iv_length }|.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Cannot downport, ALPHA");
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("downport, ALPHA = IN with WIDTH and another option is not lowered", async () => {
    const abap = `DATA lv_value TYPE string.
DATA rv_result TYPE string.
rv_result = |{ lv_value ALPHA = IN WIDTH = 10 ALIGN = RIGHT }|.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Cannot downport, ALPHA");
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("an issue without fix in the test classes does not stop the rewrite of the class", async () => {
    const clas = `CLASS zcl_downport DEFINITION PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS is_one IMPORTING val TYPE i RETURNING VALUE(result) TYPE abap_bool.
ENDCLASS.
CLASS zcl_downport IMPLEMENTATION.
  METHOD is_one.
    result = xsdbool( val = 1 ).
  ENDMETHOD.
ENDCLASS.`;
    const testclasses = `CLASS ltcl_test DEFINITION FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS test FOR TESTING.
ENDCLASS.
CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    DATA lv_value TYPE string.
    DATA lv_length TYPE i.
    DATA lv_result TYPE string.
    lv_result = |{ lv_value ALPHA = IN WIDTH = lv_length }|.
  ENDMETHOD.
ENDCLASS.`;
    // the test classes come first, as the object's files of a folder do
    const reg = new Registry(buildConfig(Version.v702)).addFiles([
      new MemoryFile("zcl_downport.clas.testclasses.abap", testclasses),
      new MemoryFile("zcl_downport.clas.abap", clas)]);
    await reg.parseAsync();
    const issues = new Downport().initialize(reg).run(reg.getFirstObject()!);
    const messages = issues.map(issue => issue.getFilename() + ": " + issue.getMessage());
    expect(messages.length).to.equal(2, messages.join("\n"));
    expect(messages[0]).to.contain("zcl_downport.clas.testclasses.abap: Cannot downport, ALPHA");
    expect(issues[0].getDefaultFix()).to.equal(undefined);
    expect(messages[1]).to.equal("zcl_downport.clas.abap: Use BOOLC");
    expect(issues[1].getDefaultFix()).to.not.equal(undefined);
  });

  it("downport, WIDTH without ALPHA stays as it is", async () => {
    const abap = `DATA lv_value TYPE string.
DATA rv_result TYPE string.
rv_result = |{ lv_value WIDTH = 10 }|.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("COND #", async () => {
    const abap = `DATA field TYPE i.
field = COND #( WHEN 'a' = 'b' THEN 2 ELSE 3 ).`;

    const expected = `DATA field TYPE i.
DATA temp1 TYPE i.
IF 'a' = 'b'.
  temp1 = 2.
ELSE.
  temp1 = 3.
ENDIF.
field = temp1.`;

    testFix(abap, expected);
  });

  it("COND #, multiple WHEN", async () => {
    const abap = `
  DATA field TYPE i.
  field = COND #(
    WHEN 'a' = 'b' THEN 2
    WHEN 'a' = 'b' THEN 2
    ELSE 3 ).`;

    const expected = `
  DATA field TYPE i.
  DATA temp1 TYPE i.
  IF 'a' = 'b'.
    temp1 = 2.
  ELSEIF 'a' = 'b'.
    temp1 = 2.
  ELSE.
    temp1 = 3.
  ENDIF.
  field = temp1.`;

    testFix(abap, expected);
  });

  it("REDUCE", async () => {
    const abap = `point_data = REDUCE string(
  INIT res = ||
  FOR point IN params-points
  NEXT res = res && |moo| ).`;

    const expected = `DATA temp1 TYPE string.
DATA(res) = ||.
LOOP AT params-points INTO DATA(point).
  res = res && |moo|.
ENDLOOP.
temp1 = res.
point_data = temp1.`;

    testFix(abap, expected);
  });

  it("REDUCE, field symbol", async () => {
    const abap = `point_data = REDUCE string(
  INIT res = ||
  FOR <point> IN params-points
  NEXT res = res && |moo| ).`;

    const expected = `DATA temp1 TYPE string.
DATA(res) = ||.
LOOP AT params-points ASSIGNING FIELD-SYMBOL(<point>).
  res = res && |moo|.
ENDLOOP.
temp1 = res.
point_data = temp1.`;

    testFix(abap, expected);
  });

  it("VALUE with FOR field symbol loop, tabular", async () => {
    const abap = `TYPES: BEGIN OF ty_turtles,
    field TYPE i,
  END OF ty_turtles.
TYPES tt_turtles TYPE STANDARD TABLE OF ty_turtles WITH DEFAULT KEY.
DATA turtles TYPE tt_turtles.
DATA new_height TYPE tt_turtles.
new_height = VALUE #( FOR <x> IN turtles ( <x> ) ).`;

    const expected = `TYPES: BEGIN OF ty_turtles,
    field TYPE i,
  END OF ty_turtles.
TYPES tt_turtles TYPE STANDARD TABLE OF ty_turtles WITH DEFAULT KEY.
DATA turtles TYPE tt_turtles.
DATA new_height TYPE tt_turtles.
DATA temp1 TYPE tt_turtles.
CLEAR temp1.
LOOP AT turtles ASSIGNING FIELD-SYMBOL(<x>).
  INSERT <x> INTO TABLE temp1.
ENDLOOP.
new_height = temp1.`;

    testFix(abap, expected);
  });

  it("nested VALUE # returning", async () => {
    const abap = `CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS method1
      IMPORTING input TYPE i.
    METHODS method2
      IMPORTING foo        TYPE i
      RETURNING VALUE(val) TYPE i.
    METHODS impl.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD method1.
  ENDMETHOD.
  METHOD method2.
  ENDMETHOD.
  METHOD impl.
    method1( method2( VALUE #( ) ) ).
  ENDMETHOD.
ENDCLASS.`;

    const expected = `CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS method1
      IMPORTING input TYPE i.
    METHODS method2
      IMPORTING foo        TYPE i
      RETURNING VALUE(val) TYPE i.
    METHODS impl.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD method1.
  ENDMETHOD.
  METHOD method2.
  ENDMETHOD.
  METHOD impl.
    DATA temp1 TYPE i.
    CLEAR temp1.
    method1( method2( temp1 ) ).
  ENDMETHOD.
ENDCLASS.`;

    testFix(abap, expected);
  });

  it("remove PARTIALLY IMPLEMENTED", async () => {
    const abap = `
    CLASS lcl_class DEFINITION.
      PUBLIC SECTION.
        INTERFACES lif_bar PARTIALLY IMPLEMENTED.
    ENDCLASS.
    CLASS lcl_class IMPLEMENTATION.
    ENDCLASS.`;

    const expected = `
    CLASS lcl_class DEFINITION.
      PUBLIC SECTION.
        INTERFACES lif_bar .
    ENDCLASS.
    CLASS lcl_class IMPLEMENTATION.
    ENDCLASS.`;

    testFix(abap, expected);
  });

  it("downport RAISE ... MESSAGE ID", async () => {
    const abap = `
RAISE EXCEPTION TYPE zcx_see MESSAGE ID 'ZSEE' NUMBER '001'.`;

    const expected = `
DATA temp1 LIKE if_t100_message=>t100key.
temp1-msgid = 'ZSEE'.
temp1-msgno = '001'.
DATA temp2 TYPE REF TO zcx_see.
CREATE OBJECT temp2.
temp2->if_t100_message~t100key = temp1.
RAISE EXCEPTION temp2.`;

    testFix(abap, expected);
  });

  it("downport RAISE ... MESSAGE ID unescaped variant", async () => {
    const abap = `
RAISE EXCEPTION TYPE zcx_foo MESSAGE ID 'ZFOO' NUMBER 002.`;

    const expected = `
DATA temp1 LIKE if_t100_message=>t100key.
temp1-msgid = 'ZFOO'.
temp1-msgno = '002'.
DATA temp2 TYPE REF TO zcx_foo.
CREATE OBJECT temp2.
temp2->if_t100_message~t100key = temp1.
RAISE EXCEPTION temp2.`;

    testFix(abap, expected);
  });

  it("downport RAISE ... MESSAGE", async () => {
    const abap = `
RAISE EXCEPTION TYPE zcx_tools MESSAGE e100(zfoo).`;

    const expected = `
DATA temp1 LIKE if_t100_message=>t100key.
temp1-msgid = 'ZFOO'.
temp1-msgno = '100'.
DATA temp2 TYPE REF TO zcx_tools.
CREATE OBJECT temp2.
temp2->if_t100_message~t100key = temp1.
RAISE EXCEPTION temp2.`;

    testFix(abap, expected);
  });

  it("downport RAISE ... MESSAGE, WITH", async () => {
    const abap = `
RAISE EXCEPTION TYPE zcx_tools MESSAGE e100(zfoo) WITH 2 3.`;

    const expected = `
DATA temp1 LIKE if_t100_message=>t100key.
temp1-msgid = 'ZFOO'.
temp1-msgno = '100'.
temp1-attr1 = 'IF_T100_DYN_MSG~MSGV1'.
temp1-attr2 = 'IF_T100_DYN_MSG~MSGV2'.
temp1-attr3 = 'IF_T100_DYN_MSG~MSGV3'.
temp1-attr4 = 'IF_T100_DYN_MSG~MSGV4'.
DATA temp2 TYPE REF TO zcx_tools.
CREATE OBJECT temp2.
temp2->if_t100_message~t100key = temp1.
temp2->if_t100_dyn_msg~msgty = 'E'.
temp2->if_t100_dyn_msg~msgv1 = 2.
temp2->if_t100_dyn_msg~msgv2 = 3.
RAISE EXCEPTION temp2.`;

    testFix(abap, expected);
  });

  it("downport RAISE ... MESSAGE, WITH", async () => {
    const abap = `
DATA ls_return TYPE bapiret2.
RAISE EXCEPTION TYPE zcx_foobar
  MESSAGE ID ls_return-id TYPE ls_return-type
  NUMBER ls_return-number WITH
  ls_return-message_v1 ls_return-message_v2
  ls_return-message_v3 ls_return-message_v4.`;

    const expected = `
DATA ls_return TYPE bapiret2.
DATA temp1 LIKE if_t100_message=>t100key.
temp1-msgid = ls_return-id.
temp1-msgno = ls_return-number.
temp1-attr1 = 'IF_T100_DYN_MSG~MSGV1'.
temp1-attr2 = 'IF_T100_DYN_MSG~MSGV2'.
temp1-attr3 = 'IF_T100_DYN_MSG~MSGV3'.
temp1-attr4 = 'IF_T100_DYN_MSG~MSGV4'.
DATA temp2 TYPE REF TO zcx_foobar.
CREATE OBJECT temp2.
temp2->if_t100_message~t100key = temp1.
temp2->if_t100_dyn_msg~msgty = 'E'.
temp2->if_t100_dyn_msg~msgv1 = ls_return-message_v1.
temp2->if_t100_dyn_msg~msgv2 = ls_return-message_v2.
temp2->if_t100_dyn_msg~msgv3 = ls_return-message_v3.
temp2->if_t100_dyn_msg~msgv4 = ls_return-message_v4.
RAISE EXCEPTION temp2.`;

    testFix(abap, expected);
  });

  it("APPEND, outline expression", async () => {
    const abap = `
FORM foo.
  DATA input_letters TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  APPEND |sdfsd| TO input_letters.
ENDFORM.`;

    const expected = `
FORM foo.
  DATA input_letters TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA temp1 LIKE LINE OF input_letters.
  temp1 = |sdfsd|.
  APPEND temp1 TO input_letters.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("COND # inside string template", async () => {
    const abap = `
DATA input TYPE string.
DATA(result) = |foo { COND #( WHEN input IS INITIAL THEN \`you\` ELSE input ) } bar|.`;

    const expected = `
DATA input TYPE string.
DATA temp1 TYPE string.
IF input IS INITIAL.
  temp1 = \`you\`.
ELSE.
  temp1 = input.
ENDIF.
DATA(result) = |foo { temp1 } bar|.`;

    testFix(abap, expected);
  });

  it("INSERT, basic remove @", async () => {
    const abap = `INSERT INTO opentest VALUES @ls_row.`;
    const expected = `INSERT INTO opentest VALUES ls_row.`;
    testFix(abap, expected);
  });

  it("COND nested in string template", async () => {
    const abap = `DATA count TYPE i.
DATA result TYPE string.
result = |{ COND #( WHEN count = 0 THEN |bar| ) }|.`;
    const expected = `DATA count TYPE i.
DATA result TYPE string.
DATA temp1 TYPE string.
IF count = 0.
  temp1 = |bar|.
ELSE.
  CLEAR temp1.
ENDIF.
result = |{ temp1 }|.`;
    testFix(abap, expected);
  });

  it("COND with LET", async () => {
    const abap = `
  WRITE COND string(
    LET current_count = 2
        new_count = current_count - 1
    IN
    WHEN current_count = 1 THEN |{ current_count }|
    ELSE |{ new_count }| ).`;
    const expected = `
  DATA temp1 TYPE string.
  DATA current_count TYPE i.
  current_count = 2.
  DATA new_count TYPE i.
  new_count = current_count - 1.
  IF current_count = 1.
    temp1 = |{ current_count }|.
  ELSE.
    temp1 = |{ new_count }|.
  ENDIF.
  WRITE temp1.`;
    testFix(abap, expected);
  });

  it("VALUE with FOR", async () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
tab = VALUE ty_tab( FOR i = 0 UNTIL i = 2 ( |hello| ) ).`;
    const expected = `
TYPES ty_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
DATA i TYPE i.
i = 0.
DATA temp3 LIKE sy-index.
temp3 = sy-index.
WHILE NOT i = 2.
  sy-index = temp3.
  INSERT |hello| INTO TABLE temp1.
  i = i + 1.
ENDWHILE.
tab = temp1.`;
    testFix(abap, expected);
  });

  it("same var, double inline", async () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA(result) = VALUE ty_tab(
  ( COND string( LET current_count = 2 IN
    WHEN current_count = 1 THEN |{ current_count }|
    ELSE |{ current_count }| )
  )
  ( COND string( LET current_count = 2 IN
    WHEN current_count = 2 THEN |{ current_count }|
    ELSE |{ current_count }| )
  ) ).`;
// note, the unit tests only perform one step
    const expected = `
TYPES ty_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
INSERT COND string( LET current_count = 2 IN
    WHEN current_count = 1 THEN |{ current_count }|
    ELSE |{ current_count }| ) INTO TABLE temp1.
INSERT COND string( LET current_count = 2 IN
    WHEN current_count = 2 THEN |{ current_count }|
    ELSE |{ current_count }| ) INTO TABLE temp1.
DATA(result) = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE row spanning several lines, line breaks kept", async () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
tab = VALUE #( ( \`aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\` &&
                 \`bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\` ) ).`;
// joined onto one line, the row would be over 255 characters, which a 702 system cuts on import
    const expected = `
TYPES ty_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
INSERT \`aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\` &&
                 \`bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\` INTO TABLE temp1.
tab = temp1.`;
    testFix(abap, expected);
  });

  it("INSERT source expression spanning several lines, line breaks kept", async () => {
    const abap = `
DATA tab TYPE string_table.
INSERT \`aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\` &&
\`bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\` INTO TABLE tab.`;
    const expected = `
DATA tab TYPE string_table.
DATA temp1 LIKE LINE OF tab.
temp1 = \`aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\` &&
\`bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\`.
INSERT temp1 INTO TABLE tab.`;
    testFix(abap, expected);
  });

  it("Move, +=", async () => {
    const abap = `
    DATA int TYPE i.
    int += 2.`;
// note, the unit tests only perform one step
    const expected = `
    DATA int TYPE i.
    int = int + 2.`;
    testFix(abap, expected);
  });

  it("Move, -=", async () => {
    const abap = `
    DATA int TYPE i.
    int -= 2.`;
// note, the unit tests only perform one step
    const expected = `
    DATA int TYPE i.
    int = int - 2.`;
    testFix(abap, expected);
  });

  it("Move, *=", async () => {
    const abap = `
    DATA int TYPE i.
    int *= 2.`;
// note, the unit tests only perform one step
    const expected = `
    DATA int TYPE i.
    int = int * 2.`;
    testFix(abap, expected);
  });

  it("Move, /=", async () => {
    const abap = `
    DATA int TYPE i.
    int /= 2.`;
// note, the unit tests only perform one step
    const expected = `
    DATA int TYPE i.
    int = int / 2.`;
    testFix(abap, expected);
  });

  it("Move, &&=", async () => {
    const abap = `
    DATA int TYPE string.
    int &&= 2.`;
// note, the unit tests only perform one step
    const expected = `
    DATA int TYPE string.
    int = int && 2.`;
    testFix(abap, expected);
  });

  it("line_exists()", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  IF line_exists( lt_list[ table_line = 123 ] ).
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  READ TABLE lt_list WITH KEY table_line = 123 TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF temp1 = 0.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists(), chained table expression, the key of the last one", async () => {
    const abap = `
TYPES: BEGIN OF ty_child,
         name TYPE string,
       END OF ty_child.
TYPES ty_children TYPE STANDARD TABLE OF ty_child WITH DEFAULT KEY.
TYPES: BEGIN OF ty_node,
         t_child TYPE ty_children,
       END OF ty_node.
DATA mt_node TYPE STANDARD TABLE OF ty_node WITH DEFAULT KEY.
DATA index TYPE i.
DATA name TYPE string.
IF line_exists( mt_node[ index ]-t_child[ name = name ] ).
  WRITE 'yes'.
ENDIF.`;
    const expected = `
TYPES: BEGIN OF ty_child,
         name TYPE string,
       END OF ty_child.
TYPES ty_children TYPE STANDARD TABLE OF ty_child WITH DEFAULT KEY.
TYPES: BEGIN OF ty_node,
         t_child TYPE ty_children,
       END OF ty_node.
DATA mt_node TYPE STANDARD TABLE OF ty_node WITH DEFAULT KEY.
DATA index TYPE i.
DATA name TYPE string.
DATA temp1 LIKE sy-subrc.
FIELD-SYMBOLS <temp1> LIKE LINE OF mt_node.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE mt_node INDEX index ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
READ TABLE <temp1>-t_child WITH KEY name = name TRANSPORTING NO FIELDS.
temp1 = sy-subrc.
IF temp1 = 0.
  WRITE 'yes'.
ENDIF.`;
    testFixAll(abap, expected);
  });

  it("line_index(), chained table expression, the key of the last one", async () => {
    const abap = `
TYPES: BEGIN OF ty_child,
         name TYPE string,
       END OF ty_child.
TYPES ty_children TYPE STANDARD TABLE OF ty_child WITH DEFAULT KEY.
TYPES: BEGIN OF ty_node,
         t_child TYPE ty_children,
       END OF ty_node.
DATA mt_node TYPE STANDARD TABLE OF ty_node WITH DEFAULT KEY.
DATA index TYPE i.
DATA name TYPE string.
DATA(i) = line_index( mt_node[ index ]-t_child[ name = name ] ).`;
    const expected = `
TYPES: BEGIN OF ty_child,
         name TYPE string,
       END OF ty_child.
TYPES ty_children TYPE STANDARD TABLE OF ty_child WITH DEFAULT KEY.
TYPES: BEGIN OF ty_node,
         t_child TYPE ty_children,
       END OF ty_node.
DATA mt_node TYPE STANDARD TABLE OF ty_node WITH DEFAULT KEY.
DATA index TYPE i.
DATA name TYPE string.
DATA i TYPE i.
DATA temp1 LIKE sy-subrc.
FIELD-SYMBOLS <temp1> LIKE LINE OF mt_node.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE mt_node INDEX index ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
READ TABLE <temp1>-t_child WITH KEY name = name TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  temp1 = sy-tabix.
ELSE.
  temp1 = 0.
ENDIF.
i = temp1.`;
    testFixAll(abap, expected);
  });

  it("line_exists(), two fields, voided", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE voided.
  IF line_exists( lt_list[ foo = 123 bar = 2 ] ).
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE voided.
  DATA temp1 LIKE sy-subrc.
  READ TABLE lt_list WITH KEY foo = 123 bar = 2 TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF temp1 = 0.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists(), two fields, two times, voided", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE voided.
  IF line_exists( lt_list[ foo = 123 bar = '2' ] ) OR line_exists( lt_list[ foo = 1 bar = 5 ] ).
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE voided.
  DATA temp1 LIKE sy-subrc.
  READ TABLE lt_list WITH KEY foo = 123 bar = '2' TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF temp1 = 0 OR line_exists( lt_list[ foo = 1 bar = 5 ] ).
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists(), index", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  IF line_exists( lt_list[ 1 ] ).
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  READ TABLE lt_list INDEX 1 TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF temp1 = 0.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_index()", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  IF line_index( lt_list[ table_line = 123 ] ) = 2.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  READ TABLE lt_list WITH KEY table_line = 123 TRANSPORTING NO FIELDS.
  IF sy-subrc = 0.
    temp1 = sy-tabix.
  ELSE.
    temp1 = 0.
  ENDIF.
  IF temp1 = 2.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("Basic SWITCH", async () => {
    const abap = `
  DATA result TYPE string.
  DATA asset_type TYPE string.
  result = SWITCH #(
    asset_type
    WHEN 'CSS' THEN |temp1|
    WHEN 'HTML' THEN |sdfs|
    ELSE |sdf| ).`;

    const expected = `
  DATA result TYPE string.
  DATA asset_type TYPE string.
  DATA temp1 TYPE string.
  CASE asset_type.
    WHEN 'CSS'.
      temp1 = |temp1|.
    WHEN 'HTML'.
      temp1 = |sdfs|.
    WHEN OTHERS.
      temp1 = |sdf|.
  ENDCASE.
  result = temp1.`;

    testFix(abap, expected);
  });

  it("Table expression, by component", async () => {
    const abap = `
TYPES: BEGIN OF ty_type,
         foo TYPE i,
       END OF ty_type.
DATA tab TYPE STANDARD TABLE OF ty_type WITH DEFAULT KEY.
WRITE tab[ foo = 2 ]-foo.`;

    const expected = `
TYPES: BEGIN OF ty_type,
         foo TYPE i,
       END OF ty_type.
DATA tab TYPE STANDARD TABLE OF ty_type WITH DEFAULT KEY.
FIELD-SYMBOLS <temp1> LIKE LINE OF tab.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE tab WITH KEY foo = 2 ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
WRITE <temp1>-foo.`;

    testFix(abap, expected);
  });

  it("SELECT SINGLE star", async () => {
    const abap = `
  SELECT SINGLE * FROM zfoobar INTO @DATA(ls_cfg) WHERE field = 'MOO'.`;

    const expected = `
  DATA ls_cfg TYPE zfoobar.
  SELECT SINGLE * FROM zfoobar INTO @ls_cfg WHERE field = 'MOO'.`;

    testFix(abap, expected);
  });

  it("inline and table expression", async () => {
    const abap = `
TYPES: BEGIN OF ty_type,
         identifier TYPE string,
         ispub      TYPE abap_bool,
       END OF ty_type.
DATA: BEGIN OF ls_meta,
        page TYPE STANDARD TABLE OF ty_type,
      END OF ls_meta.
DATA(ls_entry) = ls_meta-page[ identifier = |sdf| ispub = abap_true ].`;

    const expected = `
TYPES: BEGIN OF ty_type,
         identifier TYPE string,
         ispub      TYPE abap_bool,
       END OF ty_type.
DATA: BEGIN OF ls_meta,
        page TYPE STANDARD TABLE OF ty_type,
      END OF ls_meta.
DATA ls_entry TYPE ty_type.
ls_entry = ls_meta-page[ identifier = |sdf| ispub = abap_true ].`;

    testFix(abap, expected);
  });

  it("outline, SELECT COUNT", async () => {
    const abap = `SELECT COUNT( * ) FROM zbar INTO @DATA(lv_count) WHERE foo = 'abc'.`;
    const expected = `DATA lv_count TYPE i.
SELECT COUNT( * ) FROM zbar INTO @lv_count WHERE foo = 'abc'.`;
    testFix(abap, expected);
  });

  it("CALL METHOD with CONV #", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_token
      IMPORTING
        iv_username TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_token.
    CALL METHOD lcl=>get_token
      EXPORTING
        iv_username = CONV #( 'abc' ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_token
      IMPORTING
        iv_username TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_token.
    DATA temp1 TYPE string.
    temp1 = 'abc'.
    CALL METHOD lcl=>get_token
      EXPORTING
        iv_username = temp1.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CALL METHOD with CONV #", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_token
      IMPORTING
        iv_username TYPE string
      EXPORTING
        bar         TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_token.
    DATA lv TYPE string.
    CALL METHOD lcl=>get_token
      EXPORTING
        iv_username = CONV #( 'abc' )
      IMPORTING
        bar         = lv.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_token
      IMPORTING
        iv_username TYPE string
      EXPORTING
        bar         TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_token.
    DATA lv TYPE string.
    DATA temp1 TYPE string.
    temp1 = 'abc'.
    CALL METHOD lcl=>get_token
      EXPORTING
        iv_username = temp1
      IMPORTING
        bar         = lv.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("APPEND INITIAL LINE, voided types", async () => {
    const abap = `
    DATA tab TYPE voided.
    APPEND INITIAL LINE TO tab ASSIGNING FIELD-SYMBOL(<fs>).`;

    const expected = `
    DATA tab TYPE voided.
    FIELD-SYMBOLS <fs> LIKE LINE OF tab.
    APPEND INITIAL LINE TO tab ASSIGNING <fs>.`;

    testFix(abap, expected);
  });

  it("MAX inline", async () => {
    const abap = `
  SELECT MAX( field ) INTO @DATA(lv_field) FROM dbtab WHERE blah EQ 'sdf'.`;

    const expected = `
  DATA lv_field TYPE dbtab-field.
  SELECT MAX( field ) INTO @lv_field FROM dbtab WHERE blah EQ 'sdf'.`;

    testFix(abap, expected);
  });

  it("table expression, voided type", async () => {
    const abap = `
    DATA lt_return2 TYPE voided.
    DATA(ls_return2) = lt_return2[ type = 'E' ].`;

    const expected = `
    DATA lt_return2 TYPE voided.
    DATA ls_return2 LIKE LINE OF lt_return2.
    ls_return2 = lt_return2[ type = 'E' ].`;

    testFix(abap, expected);
  });

  it("downport, single character", async () => {
    const abap = `DATA(lv_col) = '*'.`;
    const expected = `DATA lv_col TYPE c LENGTH 1.
lv_col = '*'.`;
    testFix(abap, expected);
  });

  it("downport, zero character", async () => {
    const abap = `DATA(lv_col) = ''.`;
    const expected = `DATA lv_col TYPE c LENGTH 1.
lv_col = ''.`;
    testFix(abap, expected);
  });

  it("SELECT LOOP, basic", async () => {
    const abap = `
  SELECT * FROM voiddbtab INTO @DATA(ls_db) UP TO 1 ROWS WHERE field = 'sdfs'.
  ENDSELECT.`;
    const expected = `
  DATA ls_db TYPE voiddbtab.
  SELECT * FROM voiddbtab INTO @ls_db UP TO 1 ROWS WHERE field = 'sdfs'.
  ENDSELECT.`;
    testFix(abap, expected);
  });

  it("SELECT LOOP, downport at", async () => {
    const abap = `
  DATA ls_db TYPE voiddbtab.
  SELECT * FROM voiddbtab INTO @ls_db UP TO 1 ROWS WHERE field = 'sdfs'.
  ENDSELECT.`;
    const expected = `
  DATA ls_db TYPE voiddbtab.
  SELECT * FROM voiddbtab INTO ls_db UP TO 1 ROWS WHERE field = 'sdfs'.
  ENDSELECT.`;
    testFix(abap, expected);
  });

  it("SELECT LOOP, downport comma", async () => {
    const abap = `
  DATA ls_db TYPE voiddbtab.
  SELECT foo, bar FROM voiddbtab INTO @ls_db UP TO 1 ROWS WHERE field = 'sdfs'.
  ENDSELECT.`;
    const expected = `
  DATA ls_db TYPE voiddbtab.
  SELECT foo bar FROM voiddbtab INTO ls_db UP TO 1 ROWS WHERE field = 'sdfs'.
  ENDSELECT.`;
    testFix(abap, expected);
  });

  it("basic, SELECT INNER JOIN", async () => {
    const abap = `
SELECT aufk~aufnr, afko~aufpl, afvc~objnr
  FROM aufk
  INNER JOIN afko ON afko~aufnr = aufk~aufnr
  INNER JOIN afvc ON afvc~aufpl = afko~aufpl
  INTO TABLE @DATA(lt_data).`;
    const expected = `
TYPES: BEGIN OF temp1,
        aufnr TYPE aufk-aufnr,
        aufpl TYPE afko-aufpl,
        objnr TYPE afvc-objnr,
      END OF temp1.
DATA lt_data TYPE STANDARD TABLE OF temp1 WITH DEFAULT KEY.
SELECT aufk~aufnr, afko~aufpl, afvc~objnr
  FROM aufk
  INNER JOIN afko ON afko~aufnr = aufk~aufnr
  INNER JOIN afvc ON afvc~aufpl = afko~aufpl
  INTO TABLE @lt_data.`;
    testFix(abap, expected);
  });

  it("voided structure, VALUE", async () => {
    const abap = `
  DATA temp33 TYPE voided.
  temp33 = VALUE #( line = 'moo' ).`;
    const expected = `
  DATA temp33 TYPE voided.
  CLEAR temp33.
  temp33-line = 'moo'.`;
    testFix(abap, expected);
  });

  it("CATCH voided into inline", async () => {
    const abap = `
TRY.
  CATCH cx_bcs INTO DATA(lx_bcs_excep).
ENDTRY.`;
    const expected = `
TRY.
    DATA lx_bcs_excep TYPE REF TO cx_bcs.
  CATCH cx_bcs INTO lx_bcs_excep.
ENDTRY.`;
    testFix(abap, expected);
  });

  it("CATCH voided into inline, ok on open abap", async () => {
    const abap = `
TRY.
  CATCH cx_bcs INTO DATA(lx_bcs_excep).
ENDTRY.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("outline table expression first, type is voided", async () => {
    const abap = `
  DATA it_operations TYPE voided.
  DATA(lv_text) = it_operations[ activity = 2 ]-description.`;
    const expected = `
  DATA it_operations TYPE voided.
  FIELD-SYMBOLS <temp1> LIKE LINE OF it_operations.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE it_operations WITH KEY activity = 2 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  DATA(lv_text) = <temp1>-description.`;
    testFix(abap, expected);
  });

  it("downport, searching for type in Include", async () => {
    const abap = `FORM bar.
  DATA(lv_len) = strlen( |sdfds| ).
ENDFORM.`;
    const zincl = new MemoryFile("zincl.prog.abap", abap);
    const zinclxml = new MemoryFile("zincl.prog.xml", `<SUBC>I</SUBC>`);
    const zmain = new MemoryFile("zmain.prog.abap", `INCLUDE zincl.`);

    const reg = new Registry(buildConfig(Version.v702));
    reg.addFile(zincl);
    reg.addFile(zmain);
    reg.addFile(zinclxml);
    reg.parse();
    const issues = new Downport().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1, "single issue expected");
    expect(issues[0].getDefaultFix()).to.not.equal(undefined);
  });

  it("line_eixsts, dashed source table", async () => {
    const abap = `
    DATA ls_update TYPE voided.
    IF line_exists( ls_update-users[ table_line = 2 ] ).
    ENDIF.`;
    const expected = `
    DATA ls_update TYPE voided.
    DATA temp1 LIKE sy-subrc.
    READ TABLE ls_update-users WITH KEY table_line = 2 TRANSPORTING NO FIELDS.
    temp1 = sy-subrc.
    IF temp1 = 0.
    ENDIF.`;
    testFix(abap, expected);
  });

  it("REDUCE with WHILE", async () => {
    const abap = `
    DATA input TYPE string.
    DATA result TYPE string.
    input = 'sdfs'.
    result = REDUCE string( INIT s = 0
      FOR  i = 0 WHILE i < strlen( input )
      NEXT s = s + 1 ).
    WRITE result.`;
    const expected = `
    DATA input TYPE string.
    DATA result TYPE string.
    input = 'sdfs'.
    DATA temp1 TYPE string.
    DATA(s) = 0.
    DATA i TYPE i.
    i = 0.
    DATA temp2 LIKE sy-index.
    temp2 = sy-index.
    WHILE i < strlen( input ).
      sy-index = temp2.
      s = s + 1.
      i = i + 1.
    ENDWHILE.
    temp1 = s.
    result = temp1.
    WRITE result.`;
    testFix(abap, expected);
  });

  it("target with table expression", async () => {
    const abap = `
    DATA itab TYPE STANDARD TABLE OF i.
    APPEND 1 TO itab.
    itab[ 1 ] = 2.`;
    const expected = `
    DATA itab TYPE STANDARD TABLE OF i.
    APPEND 1 TO itab.
    FIELD-SYMBOLS <temp1> LIKE LINE OF itab.
    DATA temp2 LIKE sy-tabix.
    temp2 = sy-tabix.
    READ TABLE itab INDEX 1 ASSIGNING <temp1>.
    sy-tabix = temp2.
    IF sy-subrc <> 0.
      RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
    ENDIF.
    <temp1> = 2.`;
    testFix(abap, expected);
  });

  it("CLEAR, table expression target with component", async () => {
    const abap = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  CLEAR lt_f[ name = lv_name ]-t_range.
ENDFORM.`;
    const expected = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_f.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_f WITH KEY name = lv_name ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  CLEAR <temp1>-t_range.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("CLEAR, table expression target by index", async () => {
    const abap = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  CLEAR lt_f[ 1 ].
ENDFORM.`;
    const expected = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_f.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_f INDEX 1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  CLEAR <temp1>.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("CLEAR WITH, table expression target", async () => {
    const abap = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  CLEAR lt_f[ 1 ]-name WITH space.
ENDFORM.`;
    const expected = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_f.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_f INDEX 1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  CLEAR <temp1>-name WITH space.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("FREE, table expression target", async () => {
    const abap = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  FREE lt_f[ name = lv_name ]-t_range.
ENDFORM.`;
    const expected = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_f.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_f WITH KEY name = lv_name ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  FREE <temp1>-t_range.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("APPEND TO, table expression target", async () => {
    const abap = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  APPEND 1 TO lt_f[ name = lv_name ]-t_range.
ENDFORM.`;
    const expected = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_f.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_f WITH KEY name = lv_name ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  APPEND 1 TO <temp1>-t_range.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("DELETE WHERE, table expression target", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_item,
           done TYPE abap_bool,
         END OF ty_item.
  TYPES ty_items TYPE STANDARD TABLE OF ty_item WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_row,
           name    TYPE string,
           t_items TYPE ty_items,
         END OF ty_row.
  DATA mt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DELETE mt_rows[ 1 ]-t_items WHERE done = abap_true.
ENDFORM.`;
    const expected = `FORM bar.
  TYPES: BEGIN OF ty_item,
           done TYPE abap_bool,
         END OF ty_item.
  TYPES ty_items TYPE STANDARD TABLE OF ty_item WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_row,
           name    TYPE string,
           t_items TYPE ty_items,
         END OF ty_row.
  DATA mt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF mt_rows.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE mt_rows INDEX 1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  DELETE <temp1>-t_items WHERE done = abap_true.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("DELETE INDEX, table expression target with key", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_item,
           done TYPE abap_bool,
         END OF ty_item.
  TYPES ty_items TYPE STANDARD TABLE OF ty_item WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_row,
           name    TYPE string,
           t_items TYPE ty_items,
         END OF ty_row.
  DATA mt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DELETE mt_rows[ name = \`a\` ]-t_items INDEX 1.
ENDFORM.`;
    const expected = `FORM bar.
  TYPES: BEGIN OF ty_item,
           done TYPE abap_bool,
         END OF ty_item.
  TYPES ty_items TYPE STANDARD TABLE OF ty_item WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_row,
           name    TYPE string,
           t_items TYPE ty_items,
         END OF ty_row.
  DATA mt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF mt_rows.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE mt_rows WITH KEY name = \`a\` ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  DELETE <temp1>-t_items INDEX 1.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("DELETE ADJACENT DUPLICATES, table expression target", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_item,
           done TYPE abap_bool,
         END OF ty_item.
  TYPES ty_items TYPE STANDARD TABLE OF ty_item WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_row,
           name    TYPE string,
           t_items TYPE ty_items,
         END OF ty_row.
  DATA mt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DELETE ADJACENT DUPLICATES FROM mt_rows[ 1 ]-t_items COMPARING done.
ENDFORM.`;
    const expected = `FORM bar.
  TYPES: BEGIN OF ty_item,
           done TYPE abap_bool,
         END OF ty_item.
  TYPES ty_items TYPE STANDARD TABLE OF ty_item WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_row,
           name    TYPE string,
           t_items TYPE ty_items,
         END OF ty_row.
  DATA mt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF mt_rows.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE mt_rows INDEX 1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  DELETE ADJACENT DUPLICATES FROM <temp1>-t_items COMPARING done.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("DELETE WHERE without table expression, no change", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_item,
           done TYPE abap_bool,
         END OF ty_item.
  TYPES ty_items TYPE STANDARD TABLE OF ty_item WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_row,
           name    TYPE string,
           t_items TYPE ty_items,
         END OF ty_row.
  DATA mt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DELETE mt_rows WHERE name = \`a\`.
ENDFORM.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("INSERT INTO TABLE, table expression target", async () => {
    const abap = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  INSERT 1 INTO TABLE lt_f[ name = lv_name ]-t_range.
ENDFORM.`;
    const expected = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_f.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_f WITH KEY name = lv_name ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  INSERT 1 INTO TABLE <temp1>-t_range.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("CLEAR, plain target, no downport", async () => {
    const abap = `FORM bar.
  TYPES ty_range TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES: BEGIN OF ty_f,
           name    TYPE string,
           t_range TYPE ty_range,
         END OF ty_f.
  DATA lt_f TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  DATA ls_f TYPE ty_f.
  CLEAR ls_f-t_range.
  FREE lt_f.
ENDFORM.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("contains(), valid in v702, no downport", async () => {
    const issues = await findIssues(`
    DATA current_val TYPE string.
    IF contains( val = 'AEIOULNRST' sub = current_val ).
    ENDIF.`);
    expect(issues.length).to.equal(0);
  });

  it("VALUE, empty row", async () => {
    const abap = `
    DATA input TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    input  = VALUE #( ( ) ).`;
    const expected = `
    DATA input TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    DATA temp1 LIKE input.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    INSERT temp2 INTO TABLE temp1.
    input  = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, two empty rows", async () => {
    const abap = `
    DATA input TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    input  = VALUE #( ( ) ( ) ).`;
    const expected = `
    DATA input TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    DATA temp1 LIKE input.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    INSERT temp2 INTO TABLE temp1.
    INSERT temp2 INTO TABLE temp1.
    input  = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, row leaves out a component an earlier row set, CLEAR the row", async () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    tab = VALUE #( ( name = 'A' qty = 5 ) ( name = 'B' ) ).`;
    const expected = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA temp1 LIKE tab.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    CLEAR temp2.
    temp2-name = 'A'.
    temp2-qty = 5.
    INSERT temp2 INTO TABLE temp1.
    CLEAR temp2.
    temp2-name = 'B'.
    INSERT temp2 INTO TABLE temp1.
    tab = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, row leaves out a nested table", async () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             name  TYPE string,
             t_sub TYPE string_table,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    tab = VALUE #( ( name = 'A' t_sub = VALUE #( ( 'x' ) ) ) ( name = 'B' ) ).`;
    const expected = `
    TYPES: BEGIN OF ty_row,
             name  TYPE string,
             t_sub TYPE string_table,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA temp1 LIKE tab.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    CLEAR temp2.
    temp2-name = 'A'.
    temp2-t_sub = VALUE #( ( 'x' ) ).
    INSERT temp2 INTO TABLE temp1.
    CLEAR temp2.
    temp2-name = 'B'.
    INSERT temp2 INTO TABLE temp1.
    tab = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, row leaves out a sub-structure", async () => {
    const abap = `
    TYPES: BEGIN OF ty_sub,
             a TYPE string,
             b TYPE string,
           END OF ty_sub.
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             sub  TYPE ty_sub,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    tab = VALUE #( ( name = 'A' sub-a = 'x' ) ( name = 'B' sub-b = 'y' ) ).`;
    const expected = `
    TYPES: BEGIN OF ty_sub,
             a TYPE string,
             b TYPE string,
           END OF ty_sub.
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             sub  TYPE ty_sub,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA temp1 LIKE tab.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    CLEAR temp2.
    temp2-name = 'A'.
    temp2-sub-a = 'x'.
    INSERT temp2 INTO TABLE temp1.
    CLEAR temp2.
    temp2-name = 'B'.
    temp2-sub-b = 'y'.
    INSERT temp2 INTO TABLE temp1.
    tab = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, empty row after a filled row", async () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    tab = VALUE #( ( name = 'A' qty = 5 ) ( ) ).`;
    const expected = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA temp1 LIKE tab.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    CLEAR temp2.
    temp2-name = 'A'.
    temp2-qty = 5.
    INSERT temp2 INTO TABLE temp1.
    CLEAR temp2.
    INSERT temp2 INTO TABLE temp1.
    tab = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE with BASE, rows of different shapes", async () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA row TYPE ty_row.
    tab = VALUE #( BASE tab ( name = 'A' qty = 5 ) ( row ) ( name = 'B' ) ).`;
    const expected = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA row TYPE ty_row.
    DATA temp1 LIKE tab.
    CLEAR temp1.
    temp1 = tab.
    DATA temp2 LIKE LINE OF temp1.
    CLEAR temp2.
    temp2-name = 'A'.
    temp2-qty = 5.
    INSERT temp2 INTO TABLE temp1.
    INSERT row INTO TABLE temp1.
    CLEAR temp2.
    temp2-name = 'B'.
    INSERT temp2 INTO TABLE temp1.
    tab = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, inline target, rows of different shapes", async () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA(tab) = VALUE ty_tab( ( name = 'A' qty = 5 ) ( name = 'B' ) ).`;
    const expected = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA temp1 TYPE ty_tab.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    CLEAR temp2.
    temp2-name = 'A'.
    temp2-qty = 5.
    INSERT temp2 INTO TABLE temp1.
    CLEAR temp2.
    temp2-name = 'B'.
    INSERT temp2 INTO TABLE temp1.
    DATA(tab) = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, shared prefix, row leaves out a component", async () => {
    const abap = `
    DATA range TYPE RANGE OF i.
    range = VALUE #( sign = 'I' ( option = 'BT' low = 1 high = 5 ) ( option = 'EQ' low = 9 ) ).`;
    const expected = `
    DATA range TYPE RANGE OF i.
    DATA temp1 LIKE range.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    CLEAR temp2.
    temp2-sign = 'I'.
    temp2-option = 'BT'.
    temp2-low = 1.
    temp2-high = 5.
    INSERT temp2 INTO TABLE temp1.
    CLEAR temp2.
    temp2-sign = 'I'.
    temp2-option = 'EQ'.
    temp2-low = 9.
    INSERT temp2 INTO TABLE temp1.
    range = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, shared prefix changed between rows", async () => {
    const abap = `
    DATA range TYPE RANGE OF i.
    range = VALUE #( ( sign = 'E' option = 'EQ' low = 1 ) sign = 'I' option = 'EQ' ( low = 2 ) ).`;
    const expected = `
    DATA range TYPE RANGE OF i.
    DATA temp1 LIKE range.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    CLEAR temp2.
    temp2-sign = 'E'.
    temp2-option = 'EQ'.
    temp2-low = 1.
    INSERT temp2 INTO TABLE temp1.
    CLEAR temp2.
    temp2-sign = 'I'.
    temp2-option = 'EQ'.
    temp2-low = 2.
    INSERT temp2 INTO TABLE temp1.
    range = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE inside a loop, rows of different shapes", async () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DO 2 TIMES.
      tab = VALUE #( ( name = 'A' ) ( name = 'B' qty = 5 ) ).
    ENDDO.`;
    const expected = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DO 2 TIMES.
      DATA temp1 LIKE tab.
      CLEAR temp1.
      DATA temp2 LIKE LINE OF temp1.
      CLEAR temp2.
      temp2-name = 'A'.
      INSERT temp2 INTO TABLE temp1.
      CLEAR temp2.
      temp2-name = 'B'.
      temp2-qty = 5.
      INSERT temp2 INTO TABLE temp1.
      tab = temp1.
    ENDDO.`;
    testFix(abap, expected);
  });

  it("VALUE with FOR, rows of different shapes", async () => {
    const abap = `
    DATA range TYPE RANGE OF i.
    range = VALUE #( FOR i = 1 UNTIL i > 3 ( sign = 'I' option = 'BT' low = i high = 9 ) ( sign = 'I' option = 'EQ' low = i ) ).`;
    const expected = `
    DATA range TYPE RANGE OF i.
    DATA temp1 LIKE range.
    CLEAR temp1.
    DATA i TYPE i.
    i = 1.
    DATA temp3 LIKE sy-index.
    temp3 = sy-index.
    WHILE NOT i > 3.
      sy-index = temp3.
      DATA temp2 LIKE LINE OF temp1.
      CLEAR temp2.
      temp2-sign = 'I'.
      temp2-option = 'BT'.
      temp2-low = i.
      temp2-high = 9.
      INSERT temp2 INTO TABLE temp1.
      CLEAR temp2.
      temp2-sign = 'I'.
      temp2-option = 'EQ'.
      temp2-low = i.
      INSERT temp2 INTO TABLE temp1.
      i = i + 1.
    ENDWHILE.
    range = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, rows assign the same components in a different order, no CLEAR", async () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    tab = VALUE #( ( name = 'A' qty = 5 ) ( qty = 6 name = 'B' ) ).`;
    const expected = `
    TYPES: BEGIN OF ty_row,
             name TYPE string,
             qty  TYPE i,
           END OF ty_row.
    DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    DATA temp1 LIKE tab.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    temp2-name = 'A'.
    temp2-qty = 5.
    INSERT temp2 INTO TABLE temp1.
    temp2-qty = 6.
    temp2-name = 'B'.
    INSERT temp2 INTO TABLE temp1.
    tab = temp1.`;
    testFix(abap, expected);
  });

  it("Another REDUCE testcase", async () => {
    const abap = `
    DATA int TYPE string.
    int = REDUCE string( INIT s = || FOR i = 0 UNTIL i > 2 NEXT s = s && i ).
    WRITE int.`;
    const expected = `
    DATA int TYPE string.
    DATA temp1 TYPE string.
    DATA(s) = ||.
    DATA i TYPE i.
    i = 0.
    DATA temp2 LIKE sy-index.
    temp2 = sy-index.
    WHILE NOT i > 2.
      sy-index = temp2.
      s = s && i.
      i = i + 1.
    ENDWHILE.
    temp1 = s.
    int = temp1.
    WRITE int.`;
    testFix(abap, expected);
  });

  it("REDUCE with &&= in body", async () => {
    const abap = `
    DATA int TYPE string.
    int = REDUCE string( INIT s = || FOR i = 0 UNTIL i > 2 NEXT s &&= i ).
    WRITE int.`;
    const expected = `
    DATA int TYPE string.
    DATA temp1 TYPE string.
    DATA(s) = ||.
    DATA i TYPE i.
    i = 0.
    DATA temp2 LIKE sy-index.
    temp2 = sy-index.
    WHILE NOT i > 2.
      sy-index = temp2.
      s &&= i.
      i = i + 1.
    ENDWHILE.
    temp1 = s.
    int = temp1.
    WRITE int.`;
    testFix(abap, expected);
  });

  it("VALUE FOR IN tab", async () => {
    const abap = `
  DATA results TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA garden_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  results = VALUE #( FOR row IN garden_rows ( row ) ).`;
    const expected = `
  DATA results TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA garden_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA temp1 LIKE results.
  CLEAR temp1.
  LOOP AT garden_rows INTO DATA(row).
    INSERT row INTO TABLE temp1.
  ENDLOOP.
  results = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, double FOR loop", async () => {
    const abap = `
  DATA results TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA garden_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  results = VALUE #(
    FOR row IN garden_rows
    FOR seed = 0 WHILE seed <= 1
    ( row && seed ) ).`;
    const expected = `
  DATA results TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA garden_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA temp1 LIKE results.
    CLEAR temp1.
  LOOP AT garden_rows INTO DATA(row).
    DATA seed TYPE i.
    seed = 0.
    DATA temp3 LIKE sy-index.
    temp3 = sy-index.
    WHILE seed <= 1.
      sy-index = temp3.
      INSERT row && seed INTO TABLE temp1.
      seed = seed + 1.
    ENDWHILE.
ENDLOOP.
    results = temp1.`;
    testFix(abap, expected);
  });

  it("SWITCH, voided target", async () => {
    const abap = `
  DATA temp3 TYPE voided.
  DATA row TYPE string.
  temp3 = SWITCH #( row
    WHEN 'R' THEN 'radishes'
    WHEN 'V' THEN 'violets' ).`;
    const expected = `
  DATA temp3 TYPE voided.
  DATA row TYPE string.
  DATA temp1 LIKE temp3.
  CASE row.
    WHEN 'R'.
      temp1 = 'radishes'.
    WHEN 'V'.
      temp1 = 'violets'.
  ENDCASE.
  temp3 = temp1.`;
    testFix(abap, expected);
  });

  it("double FOR, remember LET", async () => {
    const abap = `
  DATA results TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA garden_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  results = VALUE #(
    FOR row IN garden_rows
    FOR seed = 0 WHILE seed <= 1
    LET offset = 2 IN
    ( row && offset ) ).`;
    const expected = `
  DATA results TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA garden_rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA temp1 LIKE results.
    CLEAR temp1.
  LOOP AT garden_rows INTO DATA(row).
    DATA seed TYPE i.
    seed = 0.
    DATA temp3 LIKE sy-index.
    temp3 = sy-index.
    WHILE seed <= 1.
      sy-index = temp3.
    DATA offset TYPE i.
    offset = 2.
      INSERT row && offset INTO TABLE temp1.
      seed = seed + 1.
    ENDWHILE.
ENDLOOP.
    results = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, LINES OF", async () => {
    const abap = `
  DATA index TYPE i.
  DATA tab1 TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA tab2 TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  tab2 = VALUE #( ( LINES OF tab1 TO index ) ).`;
    const expected = `
  DATA index TYPE i.
  DATA tab1 TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA tab2 TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA temp1 LIKE tab2.
  CLEAR temp1.
  INSERT LINES OF tab1 TO index INTO TABLE temp1.
  tab2 = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE, LINES OF, USING KEY in front of FROM and TO", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( ( LINES OF t USING KEY s FROM 2 TO 3 ) ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
INSERT LINES OF t USING KEY s FROM 2 TO 3 INTO TABLE temp1.
u = temp1.`;
    testFix(abap, expected);
  });

  it("target, table expression, with key", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         letter  TYPE string,
         is_seen TYPE abap_bool,
       END OF ty_row.
DATA seen_letters TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
seen_letters[ letter = 'A' ]-is_seen = abap_true.`;
    const expected = `
TYPES: BEGIN OF ty_row,
         letter  TYPE string,
         is_seen TYPE abap_bool,
       END OF ty_row.
DATA seen_letters TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
FIELD-SYMBOLS <temp1> LIKE LINE OF seen_letters.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE seen_letters WITH KEY letter = 'A' ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
<temp1>-is_seen = abap_true.`;
    testFix(abap, expected);
  });

  it("SWITCH, inferred char, outline DATA()", async () => {
    const abap = `
  DATA bottle TYPE i.
  DATA(left) = SWITCH #( bottle
    WHEN 0 THEN 'bottle'
    WHEN 1 THEN 'no more bottles' ).`;
    const expected = `
  DATA bottle TYPE i.
  DATA left TYPE c LENGTH 6.
  left = SWITCH #( bottle
    WHEN 0 THEN 'bottle'
    WHEN 1 THEN 'no more bottles' ).`;
    testFix(abap, expected);
  });

  it("COND, inferred char, outline DATA()", async () => {
    const abap = `
    data bottle type i.
    data(what_to_take_down) = cond #( when bottle > 1 then 'one' else 'it' ).`;
    const expected = `
    data bottle type i.
    DATA what_to_take_down TYPE c LENGTH 3.
    what_to_take_down = cond #( when bottle > 1 then 'one' else 'it' ).`;
    testFix(abap, expected);
  });

  it("COND, inferred, simple", async () => {
    const abap = `
    data bottle type i.
    DATA what_to_take_down TYPE c LENGTH 3.
    what_to_take_down = cond #( when bottle > 1 then 'one' else 'it' ).`;
    const expected = `
    data bottle type i.
    DATA what_to_take_down TYPE c LENGTH 3.
    DATA temp1 LIKE what_to_take_down.
    IF bottle > 1.
      temp1 = 'one'.
    ELSE.
      temp1 = 'it'.
    ENDIF.
    what_to_take_down = temp1.`;
    testFix(abap, expected);
  });

  it("REDUCE, should init var", async () => {
    const abap = `
  DATA result TYPE i.
  result = REDUCE i(
      INIT s = 0
      FOR i = 2 UNTIL i > 4
      NEXT s = s + i ).`;
    const expected = `
  DATA result TYPE i.
  DATA temp1 TYPE i.
  DATA(s) = 0.
  DATA i TYPE i.
  i = 2.
  DATA temp2 LIKE sy-index.
  temp2 = sy-index.
  WHILE NOT i > 4.
    sy-index = temp2.
    s = s + i.
    i = i + 1.
  ENDWHILE.
  temp1 = s.
  result = temp1.`;
    testFix(abap, expected);
  });

  it("CONV with calculation", async () => {
    const abap = `
DATA: BEGIN OF ls_time,
        hours   TYPE i,
        minutes TYPE i,
      END OF ls_time.
DATA rv_time TYPE i.
rv_time = CONV decfloat34( frac( ( ls_time-hours * 60 + ls_time-minutes ) / 1440 ) ) * 1440.`;
    const expected = `
DATA: BEGIN OF ls_time,
        hours   TYPE i,
        minutes TYPE i,
      END OF ls_time.
DATA rv_time TYPE i.
DATA temp1 TYPE decfloat34.
temp1 = frac( ( ls_time-hours * 60 + ls_time-minutes ) / 1440 ).
rv_time = temp1 * 1440.`;
    testFix(abap, expected);
  });

  it("REDUCE with WHERE", async () => {
    const abap = `
TYPES: BEGIN OF ty_letter_value,
  letter(1) TYPE c,
  value     TYPE i,
END OF ty_letter_value.
DATA letter_values TYPE TABLE OF ty_letter_value.
DATA char_list    TYPE TABLE OF c.
DATA result TYPE i.
result = REDUCE i(
  INIT x = 0
  FOR letter_value IN letter_values
  FOR char IN char_list WHERE ( table_line = letter_value-letter )
  NEXT x = x + letter_value-value ).`;
    const expected = `
TYPES: BEGIN OF ty_letter_value,
  letter(1) TYPE c,
  value     TYPE i,
END OF ty_letter_value.
DATA letter_values TYPE TABLE OF ty_letter_value.
DATA char_list    TYPE TABLE OF c.
DATA result TYPE i.
DATA temp1 TYPE i.
DATA(x) = 0.
LOOP AT letter_values INTO DATA(letter_value).
LOOP AT char_list INTO DATA(char) WHERE table_line = letter_value-letter.
  x = x + letter_value-value.
ENDLOOP.
ENDLOOP.
temp1 = x.
result = temp1.`;
    testFix(abap, expected);
  });

  it("method conditional", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo RETURNING VALUE(result) TYPE abap_bool.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    IF foo( ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo RETURNING VALUE(result) TYPE abap_bool.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    IF foo( ) IS NOT INITIAL.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("COND, a CAST in a THEN branch is not run before the IF", async () => {
    const abap = `
FORM foo USING descr TYPE REF TO cl_abap_typedescr.
  DATA dec TYPE i.
  dec = COND i( WHEN descr->type_kind = cl_abap_typedescr=>typekind_packed
                THEN CAST cl_abap_elemdescr( descr )->decimals
                ELSE 0 ).
ENDFORM.`;
    const expected = `
FORM foo USING descr TYPE REF TO cl_abap_typedescr.
  DATA dec TYPE i.
  DATA temp1 TYPE i.
  IF descr->type_kind = cl_abap_typedescr=>typekind_packed.
    DATA temp2 TYPE REF TO cl_abap_elemdescr.
    temp2 ?= descr.
    temp1 = temp2->decimals.
  ELSE.
    temp1 = 0.
  ENDIF.
  dec = temp1.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("COND, a CONV in a THEN branch is not run before the IF", async () => {
    const abap = `
FORM foo USING kind TYPE string text TYPE string.
  DATA lines TYPE i.
  lines = COND i( WHEN kind = \`SKIP\` THEN nmax( val1 = 1 val2 = CONV i( text ) ) ELSE 1 ).
ENDFORM.`;
    const expected = `
FORM foo USING kind TYPE string text TYPE string.
  DATA lines TYPE i.
  DATA temp1 TYPE i.
  IF kind = \`SKIP\`.
    DATA temp2 TYPE i.
    temp2 = text.
    temp1 = nmax( val1 = 1 val2 = temp2 ).
  ELSE.
    temp1 = 1.
  ENDIF.
  lines = temp1.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("COND, a CAST in the ELSE branch is not run before the IF", async () => {
    const abap = `
FORM foo USING obj TYPE REF TO object name TYPE string.
  DATA type TYPE REF TO cl_abap_objectdescr.
  type = COND #( WHEN obj IS BOUND
                 THEN CAST cl_abap_objectdescr( cl_abap_typedescr=>describe_by_object_ref( obj ) )
                 ELSE CAST cl_abap_objectdescr( cl_abap_typedescr=>describe_by_name( name ) ) ).
ENDFORM.`;
    const expected = `
FORM foo USING obj TYPE REF TO object name TYPE string.
  DATA type TYPE REF TO cl_abap_objectdescr.
  DATA temp1 LIKE type.
  IF obj IS BOUND.
    DATA temp2 TYPE REF TO cl_abap_objectdescr.
    temp2 ?= cl_abap_typedescr=>describe_by_object_ref( obj ).
    temp1 = temp2.
  ELSE.
    DATA temp3 TYPE REF TO cl_abap_objectdescr.
    temp3 ?= cl_abap_typedescr=>describe_by_name( name ).
    temp1 = temp3.
  ENDIF.
  type = temp1.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("COND without ELSE should CLEAR", async () => {
    const abap = `
    DATA int TYPE i.
    int = COND #( WHEN 10 <> 20 THEN 1 ).`;
    const expected = `
    DATA int TYPE i.
    DATA temp1 TYPE i.
    IF 10 <> 20.
      temp1 = 1.
    ELSE.
      CLEAR temp1.
    ENDIF.
    int = temp1.`;
    testFix(abap, expected);
  });

  it("table expression with key specified", async () => {
    const abap = `
    TYPES:
      BEGIN OF cipher_dict_struct,
        plain  TYPE c LENGTH 1,
        cipher TYPE c LENGTH 1,
      END OF cipher_dict_struct.
    DATA
      cipher_dict TYPE HASHED TABLE OF cipher_dict_struct
        WITH UNIQUE KEY plain
        WITH UNIQUE HASHED KEY cipher_key COMPONENTS cipher.
    DATA foo TYPE c LENGTH 1.
    foo = cipher_dict[ KEY cipher_key cipher = '' ]-plain.`;
    const expected = `
    TYPES:
      BEGIN OF cipher_dict_struct,
        plain  TYPE c LENGTH 1,
        cipher TYPE c LENGTH 1,
      END OF cipher_dict_struct.
    DATA
      cipher_dict TYPE HASHED TABLE OF cipher_dict_struct
        WITH UNIQUE KEY plain
        WITH UNIQUE HASHED KEY cipher_key COMPONENTS cipher.
    DATA foo TYPE c LENGTH 1.
    FIELD-SYMBOLS <temp1> LIKE LINE OF cipher_dict.
    DATA temp2 LIKE sy-tabix.
    temp2 = sy-tabix.
    READ TABLE cipher_dict WITH KEY cipher_key COMPONENTS cipher = '' ASSIGNING <temp1>.
    sy-tabix = temp2.
    IF sy-subrc <> 0.
      RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
    ENDIF.
    foo = <temp1>-plain.`;
    testFix(abap, expected);
  });

  const keyedTable = `TYPES: BEGIN OF ty_row,
         k TYPE i,
         v TYPE i,
       END OF ty_row.
DATA it TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY k WITH NON-UNIQUE SORTED KEY sec_key COMPONENTS v.
DATA st TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA s TYPE ty_row.
DATA r TYPE REF TO ty_row.
DATA i TYPE i.
FIELD-SYMBOLS <fs> TYPE ty_row.
`;

  it("table expression, KEY primary_key COMPONENTS", async () => {
    const abap = keyedTable + `s = it[ KEY primary_key COMPONENTS k = 1 ].`;
    const expected = keyedTable + `FIELD-SYMBOLS <temp1> LIKE LINE OF it.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE it WITH KEY k = 1 ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
s = <temp1>.`;
    testFix(abap, expected);
  });

  it("table expression, KEY primary_key without COMPONENTS, standard table", async () => {
    const abap = keyedTable + `s = st[ KEY primary_key k = 1 v = 2 ].`;
    const expected = keyedTable + `FIELD-SYMBOLS <temp1> LIKE LINE OF st.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE st WITH KEY k = 1 v = 2 ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
s = <temp1>.`;
    testFix(abap, expected);
  });

  it("table expression, KEY secondary key COMPONENTS", async () => {
    const abap = keyedTable + `i = it[ KEY sec_key COMPONENTS v = 1 ]-k.`;
    const expected = keyedTable + `FIELD-SYMBOLS <temp1> LIKE LINE OF it.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE it WITH KEY sec_key COMPONENTS v = 1 ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
i = <temp1>-k.`;
    testFix(abap, expected);
  });

  it("table expression, KEY secondary key INDEX", async () => {
    const abap = keyedTable + `s = it[ KEY sec_key INDEX 1 ].`;
    const expected = keyedTable + `FIELD-SYMBOLS <temp1> LIKE LINE OF it.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE it INDEX 1 USING KEY sec_key ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
s = <temp1>.`;
    testFix(abap, expected);
  });

  it("table expression as target, KEY primary_key", async () => {
    const abap = keyedTable + `it[ KEY primary_key k = 1 ]-v = 2.`;
    const expected = keyedTable + `FIELD-SYMBOLS <temp1> LIKE LINE OF it.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE it WITH KEY k = 1 ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
<temp1>-v = 2.`;
    testFix(abap, expected);
  });

  it("ASSIGN table expression, KEY primary_key COMPONENTS", async () => {
    const abap = keyedTable + `ASSIGN it[ KEY primary_key COMPONENTS k = 1 ] TO <fs>.`;
    const expected = keyedTable + `READ TABLE it WITH KEY k = 1 ASSIGNING <fs>.`;
    testFix(abap, expected);
  });

  it("ASSIGN table expression, KEY secondary key", async () => {
    const abap = keyedTable + `ASSIGN it[ KEY sec_key v = 1 ] TO <fs>.`;
    const expected = keyedTable + `READ TABLE it WITH KEY sec_key COMPONENTS v = 1 ASSIGNING <fs>.`;
    testFix(abap, expected);
  });

  it("ASSIGN table expression, KEY secondary key INDEX", async () => {
    const abap = keyedTable + `ASSIGN it[ KEY sec_key INDEX 1 ] TO <fs>.`;
    const expected = keyedTable + `READ TABLE it INDEX 1 USING KEY sec_key ASSIGNING <fs>.`;
    testFix(abap, expected);
  });

  it("ASSIGN table expression, INDEX", async () => {
    const abap = keyedTable + `ASSIGN it[ INDEX 1 ] TO <fs>.`;
    const expected = keyedTable + `READ TABLE it INDEX 1 ASSIGNING <fs>.`;
    testFix(abap, expected);
  });

  it("line_exists(), KEY primary_key COMPONENTS", async () => {
    const abap = keyedTable + `IF line_exists( it[ KEY primary_key COMPONENTS k = 1 ] ).
ENDIF.`;
    const expected = keyedTable + `DATA temp1 LIKE sy-subrc.
READ TABLE it WITH KEY k = 1 TRANSPORTING NO FIELDS.
temp1 = sy-subrc.
IF temp1 = 0.
ENDIF.`;
    testFix(abap, expected);
  });

  it("line_exists(), KEY secondary key", async () => {
    const abap = keyedTable + `IF line_exists( it[ KEY sec_key v = 1 ] ).
ENDIF.`;
    const expected = keyedTable + `DATA temp1 LIKE sy-subrc.
READ TABLE it WITH KEY sec_key COMPONENTS v = 1 TRANSPORTING NO FIELDS.
temp1 = sy-subrc.
IF temp1 = 0.
ENDIF.`;
    testFix(abap, expected);
  });

  it("line_index(), KEY secondary key INDEX", async () => {
    const abap = keyedTable + `i = line_index( it[ KEY sec_key INDEX 1 ] ).`;
    const expected = keyedTable + `DATA temp1 LIKE sy-subrc.
READ TABLE it INDEX 1 USING KEY sec_key TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  temp1 = sy-tabix.
ELSE.
  temp1 = 0.
ENDIF.
i = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE OPTIONAL, KEY primary_key COMPONENTS", async () => {
    const abap = keyedTable + `s = VALUE #( it[ KEY primary_key COMPONENTS k = 1 ] OPTIONAL ).`;
    const expected = keyedTable + `DATA temp1 TYPE ty_row.
CLEAR temp1.
DATA temp2 TYPE ty_row.
READ TABLE it INTO temp2 WITH KEY k = 1.
IF sy-subrc = 0.
  temp1 = temp2.
ENDIF.
s = temp1.`;
    testFixAll(abap, expected);
  });

  it("VALUE OPTIONAL, KEY secondary key COMPONENTS", async () => {
    const abap = keyedTable + `s = VALUE #( it[ KEY sec_key COMPONENTS v = 1 ] OPTIONAL ).`;
    const expected = keyedTable + `DATA temp1 TYPE ty_row.
CLEAR temp1.
DATA temp2 TYPE ty_row.
READ TABLE it INTO temp2 WITH KEY sec_key COMPONENTS v = 1.
IF sy-subrc = 0.
  temp1 = temp2.
ENDIF.
s = temp1.`;
    testFixAll(abap, expected);
  });

  it("REF table expression, KEY primary_key", async () => {
    const abap = keyedTable + `r = REF #( it[ KEY primary_key k = 1 ] ).`;
    const expected = keyedTable + `FIELD-SYMBOLS <temp1> TYPE ty_row.
READ TABLE it WITH KEY k = 1 ASSIGNING <temp1>.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
GET REFERENCE OF <temp1> INTO r.`;
    testFixAll(abap, expected);
  });

  it("ASSIGN table expression, dynamic component", async () => {
    const abap = keyedTable + `ASSIGN it[ ('K') = 1 ] TO <fs>.`;
    const expected = keyedTable + `READ TABLE it WITH KEY ('K') = 1 ASSIGNING <fs>.`;
    testFix(abap, expected);
  });

  // every form of a table expression with a key, in every statement that lowers one:
  // the downported code has no finding from check_syntax and parser_error at 702
  const keyForms = [
    "KEY primary_key COMPONENTS k = 1",
    "KEY primary_key k = 1",
    "KEY PRIMARY_KEY COMPONENTS k = 1 v = 2",
    "KEY primary_key INDEX 1",
    "KEY sec_key COMPONENTS v = 1",
    "KEY sec_key v = 1",
    "KEY sec_key INDEX 1"];
  const keyStatements = [
    "s = it[ # ].",
    "s = st[ # ].",
    "it[ # ]-v = 2.",
    "ASSIGN it[ # ] TO <fs>.",
    "IF line_exists( it[ # ] ).\nENDIF.",
    "i = line_index( it[ # ] ).",
    "s = VALUE #( it[ # ] OPTIONAL ).",
    "r = REF #( it[ # ] )."];

  for (const statement of keyStatements) {
    for (const form of keyForms) {
      const abap = keyedTable + statement.replace("[ # ]", "[ " + form + " ]");
      it("valid 702 after downport, " + abap.split("\n")[10], async () => {
        const reg = new Registry(buildConfig(Version.v702)).addFile(new MemoryFile("zfoo.prog.abap", abap));
        reg.parse();
        const rule = new Downport();
        for (let iteration = 0; iteration < 20; iteration++) {
          const issues = rule.initialize(reg).run(reg.getFirstObject()!).filter(issue => issue.getDefaultFix() !== undefined);
          if (issues.length === 0) {
            break;
          }
          for (const issue of [...issues].reverse()) {
            applyEditSingle(reg, issue.getDefaultFix()!);
          }
          reg.parse();
        }
        const fixed = reg.getFirstObject()!.getFiles()[0].getRaw();
        expect(fixed).to.not.include("[");

        const conf = Config.getDefault().get();
        conf.syntax.version = Version.v702;
        conf.rules = {"check_syntax": true, "parser_error": true};
        const found = new Registry(new Config(JSON.stringify(conf))).addFile(new MemoryFile("zfoo.prog.abap", fixed)).parse().findIssues();
        expect(found.map(issue => issue.getMessage()).join("\n")).to.equal("", fixed);
      });
    }
  }

  it("REDUCE, str should be TYPE string", async () => {
    const abap = `
DATA result TYPE string.
result = REDUCE string(
           INIT str TYPE string
           FOR i = 0 UNTIL i = 5
           NEXT str = |sdf| ).`;
    const expected = `
DATA result TYPE string.
DATA temp1 TYPE string.
DATA str TYPE string.
DATA i TYPE i.
i = 0.
DATA temp2 LIKE sy-index.
temp2 = sy-index.
WHILE NOT i = 5.
  sy-index = temp2.
  str = |sdf|.
  i = i + 1.
ENDWHILE.
temp1 = str.
result = temp1.`;
    testFix(abap, expected);
  });

  it("FOR, negative increment", async () => {
    const abap = `
  DATA count TYPE i.
  DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  result = VALUE #(
    FOR i = count THEN i - 1 WHILE i GT 5
    ( |dsf| )
    ( || ) ).`;
    const expected = `
  DATA count TYPE i.
  DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA temp1 LIKE result.
  CLEAR temp1.
  DATA i TYPE i.
  i = count.
  DATA temp3 LIKE sy-index.
  temp3 = sy-index.
  WHILE i GT 5.
    sy-index = temp3.
    INSERT |dsf| INTO TABLE temp1.
    INSERT || INTO TABLE temp1.
    i = i - 1.
  ENDWHILE.
  result = temp1.`;
    testFix(abap, expected);
  });

  it("FOR, should not change sy-index", async () => {
    const abap = `
    DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    result = VALUE #(
      FOR i = 0 WHILE i < 2
      ( |{ sy-index }| )
      ( || ) ).`;
    const expected = `
    DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    DATA temp1 LIKE result.
    CLEAR temp1.
    DATA i TYPE i.
    i = 0.
    DATA temp3 LIKE sy-index.
    temp3 = sy-index.
    WHILE i < 2.
      sy-index = temp3.
      INSERT |{ sy-index }| INTO TABLE temp1.
      INSERT || INTO TABLE temp1.
      i = i + 1.
    ENDWHILE.
    result = temp1.`;
    testFix(abap, expected);
  });

  it("Typed CONV", async () => {
    const abap = `TYPES type_e_letter TYPE c LENGTH 1.
TYPES type_t_letter TYPE STANDARD TABLE OF type_e_letter WITH NON-UNIQUE DEFAULT KEY.
DATA rt_letter TYPE type_t_letter.
INSERT CONV #( 'a' ) INTO TABLE rt_letter.`;
    const expected = `TYPES type_e_letter TYPE c LENGTH 1.
TYPES type_t_letter TYPE STANDARD TABLE OF type_e_letter WITH NON-UNIQUE DEFAULT KEY.
DATA rt_letter TYPE type_t_letter.
DATA temp1 LIKE LINE OF rt_letter.
temp1 = 'a'.
INSERT temp1 INTO TABLE rt_letter.`;
    testFix(abap, expected);
  });

  it("INSERT CONV INTO TABLE, use row type of table", async () => {
    const abap = `TYPES ty_key TYPE c LENGTH 4.
TYPES: BEGIN OF ty_row,
         key   TYPE ty_key,
         begda TYPE d,
       END OF ty_row.
TYPES ty_tab TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY table_line.
DATA mt_tab TYPE ty_tab.
DATA lv_key TYPE ty_key.
INSERT CONV ty_key( lv_key ) INTO TABLE mt_tab.`;
    const expected = `TYPES ty_key TYPE c LENGTH 4.
TYPES: BEGIN OF ty_row,
         key   TYPE ty_key,
         begda TYPE d,
       END OF ty_row.
TYPES ty_tab TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY table_line.
DATA mt_tab TYPE ty_tab.
DATA lv_key TYPE ty_key.
DATA temp1 LIKE LINE OF mt_tab.
temp1 = lv_key.
INSERT temp1 INTO TABLE mt_tab.`;
    testFix(abap, expected);
  });

  it("APPEND CONV TO, use row type of table", async () => {
    const abap = `TYPES ty_key TYPE c LENGTH 4.
TYPES ty_tab TYPE STANDARD TABLE OF ty_key WITH DEFAULT KEY.
DATA mt_tab TYPE ty_tab.
DATA lv_key TYPE ty_key.
APPEND CONV ty_key( lv_key ) TO mt_tab.`;
    const expected = `TYPES ty_key TYPE c LENGTH 4.
TYPES ty_tab TYPE STANDARD TABLE OF ty_key WITH DEFAULT KEY.
DATA mt_tab TYPE ty_tab.
DATA lv_key TYPE ty_key.
DATA temp1 LIKE LINE OF mt_tab.
temp1 = lv_key.
APPEND temp1 TO mt_tab.`;
    testFix(abap, expected);
  });

  it("CONV nested inside VALUE, keep CONV type", async () => {
    const abap = `TYPES ty_key TYPE c LENGTH 4.
TYPES: BEGIN OF ty_row,
         key TYPE ty_key,
       END OF ty_row.
DATA mt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_key TYPE string.
INSERT VALUE ty_row( key = CONV ty_key( lv_key ) ) INTO TABLE mt_tab.`;
    const expected = `TYPES ty_key TYPE c LENGTH 4.
TYPES: BEGIN OF ty_row,
         key TYPE ty_key,
       END OF ty_row.
DATA mt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_key TYPE string.
DATA temp1 TYPE ty_row.
CLEAR temp1.
DATA temp2 TYPE ty_key.
temp2 = lv_key.
temp1-key = temp2.
INSERT temp1 INTO TABLE mt_tab.`;
    testFixAll(abap, expected);
  });

  it("VALUE with BASE", async () => {
    const abap = `
  DATA result TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  APPEND 1 TO result.
  result = VALUE #( BASE result ( 5 ) ).`;
    const expected = `
  DATA result TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  APPEND 1 TO result.
  DATA temp1 LIKE result.
  CLEAR temp1.
  temp1 = result.
  INSERT 5 INTO TABLE temp1.
  result = temp1.`;
    testFix(abap, expected);
  });

  it("FIND, RESULTS inline", async () => {
    const abap = `
    FIND ALL OCCURRENCES OF REGEX 'abc' IN 'sdf' RESULTS DATA(result_table).`;
    const expected = `
    DATA result_table TYPE match_result_tab.
    FIND ALL OCCURRENCES OF REGEX 'abc' IN 'sdf' RESULTS result_table.`;
    testFix(abap, expected);
  });

  it("CAST, infer", async () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING foo TYPE REF TO lcl_bar.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD m.
    DATA var TYPE REF TO lcl_bar.
    m( CAST #( var ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING foo TYPE REF TO lcl_bar.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD m.
    DATA var TYPE REF TO lcl_bar.
    DATA temp1 TYPE REF TO lcl_bar.
    temp1 ?= var.
    m( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("ref variable name with CAST", async () => {
    const abap = `foo = CAST asdf( cl_abap_structdescr=>describe_by_data( ref ) ).`;
    const expected = `DATA temp1 TYPE REF TO asdf.
temp1 ?= cl_abap_structdescr=>describe_by_data( ref ).
foo = temp1.`;
    testFix(abap, expected);
  });

  it("structured ENUM", async () => {
    const abap = `
TYPES:
  BEGIN OF ENUM enum_formatting_option STRUCTURE formatting_option,
    no_formatting VALUE IS INITIAL,
    camel_case    VALUE 1,
  END OF ENUM enum_formatting_option STRUCTURE formatting_option.`;
    const expected = `
TYPES enum_formatting_option TYPE string.
CONSTANTS: BEGIN OF formatting_option,
             no_formatting TYPE enum_formatting_option VALUE IS INITIAL,
             camel_case TYPE enum_formatting_option VALUE 1,
           END OF formatting_option.`;
    testFix(abap, expected);
  });

  it("structured ENUM, no value defined", async () => {
    const abap = `
TYPES: BEGIN OF ENUM enum_type_info STRUCTURE type_info,
         string,
         numeric,
       END OF ENUM enum_type_info STRUCTURE type_info.`;
    const expected = `
TYPES enum_type_info TYPE string.
CONSTANTS: BEGIN OF type_info,
             string TYPE enum_type_info VALUE '1',
             numeric TYPE enum_type_info VALUE '2',
           END OF type_info.`;
    testFix(abap, expected);
  });

  it("SELECT, spaces within IN", async () => {
    const abap = `
  DATA ls_t000 TYPE t000.
  SELECT SINGLE * FROM t000 INTO ls_t000 WHERE cccategory IN ( 'S', 'C' ).`;
    const expected = `
  DATA ls_t000 TYPE t000.
  SELECT SINGLE * FROM t000 INTO ls_t000 WHERE cccategory IN ('S', 'C').`;
    testFix(abap, expected);
  });

  it("COND, typing", async () => {
    const abap = `
TYPES: BEGIN OF ty_abap_value_mapping,
         target_type TYPE string,
       END OF ty_abap_value_mapping.
DATA abap_value_mapping TYPE ty_abap_value_mapping.
DATA foo TYPE i.
DATA(type) = COND #(
  WHEN foo IS NOT INITIAL
  THEN abap_value_mapping-target_type
  ELSE 'bar' ).`;
    const expected = `
TYPES: BEGIN OF ty_abap_value_mapping,
         target_type TYPE string,
       END OF ty_abap_value_mapping.
DATA abap_value_mapping TYPE ty_abap_value_mapping.
DATA foo TYPE i.
DATA temp1 TYPE ty_abap_value_mapping-target_type.
IF foo IS NOT INITIAL.
  temp1 = abap_value_mapping-target_type.
ELSE.
  temp1 = 'bar'.
ENDIF.
DATA(type) = temp1.`;
    testFix(abap, expected);
  });

  it("COND, typing, with type in interface", async () => {
    const abap = `
INTERFACE lif.
  TYPES: BEGIN OF ty_abap_value_mapping,
           target_type TYPE string,
         END OF ty_abap_value_mapping.
ENDINTERFACE.

DATA abap_value_mapping TYPE lif=>ty_abap_value_mapping.
DATA foo TYPE i.
DATA(type) = COND #(
  WHEN foo IS NOT INITIAL
  THEN abap_value_mapping-target_type
  ELSE 'bar' ).`;
    const expected = `
INTERFACE lif.
  TYPES: BEGIN OF ty_abap_value_mapping,
           target_type TYPE string,
         END OF ty_abap_value_mapping.
ENDINTERFACE.

DATA abap_value_mapping TYPE lif=>ty_abap_value_mapping.
DATA foo TYPE i.
DATA temp1 TYPE lif=>ty_abap_value_mapping-target_type.
IF foo IS NOT INITIAL.
  temp1 = abap_value_mapping-target_type.
ELSE.
  temp1 = 'bar'.
ENDIF.
DATA(type) = temp1.`;
    testFix(abap, expected);
  });

  it("generic types should infer to non generic if possible", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF typefoo,
             field TYPE string,
             msgty TYPE c LENGTH 1,
           END OF typefoo.
    METHODS foo IMPORTING moo TYPE any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA exp_message TYPE typefoo.
    foo( VALUE #( BASE exp_message msgty = 'E' ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF typefoo,
             field TYPE string,
             msgty TYPE c LENGTH 1,
           END OF typefoo.
    METHODS foo IMPORTING moo TYPE any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA exp_message TYPE typefoo.
    DATA temp1 TYPE lcl=>typefoo.
    CLEAR temp1.
    temp1 = exp_message.
    temp1-msgty = 'E'.
    foo( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("should downport to qualified type name, not basic type", async () => {
    const abap = `
INTERFACE lif.
  TYPES type TYPE i.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS get RETURNING VALUE(result) TYPE lif=>type.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
    DATA(sdfs) = get( ).
    WRITE result.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
INTERFACE lif.
  TYPES type TYPE i.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS get RETURNING VALUE(result) TYPE lif=>type.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
    DATA sdfs TYPE lif=>type.
    sdfs = get( ).
    WRITE result.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("MESSAGE WITH non simple source", async () => {
    const abap = `
  DATA name_of_constant TYPE string.
  DATA name_of_source TYPE string.
  MESSAGE e000(aa) WITH name_of_source && '=>' && name_of_constant.`;
    const expected = `
  DATA name_of_constant TYPE string.
  DATA name_of_source TYPE string.
  DATA(temp1) = name_of_source && '=>' && name_of_constant.
  MESSAGE e000(aa) WITH temp1.`;
    testFix(abap, expected);
  });

  it("Inline with NEW, must outline", async () => {
    const abap = `DATA(foobar) = NEW zcl_foobar( ).`;
    const expected = `DATA temp1 TYPE REF TO zcl_foobar.
CREATE OBJECT temp1 TYPE zcl_foobar.
DATA(foobar) = temp1.`;
    testFix(abap, expected);
  });

  it("READ with key VALUE infer", async () => {
    const abap = `
TYPES: BEGIN OF bar,
         name1 TYPE string,
         name2 TYPE string,
       END OF bar.
TYPES: BEGIN OF foo,
         keyname TYPE bar,
       END OF foo.
DATA result TYPE STANDARD TABLE OF foo WITH DEFAULT KEY.
READ TABLE result WITH KEY keyname = VALUE #( name1 = 'sdfs' name2 = 'sdfsd' ) TRANSPORTING NO FIELDS.`;
    const expected = `
TYPES: BEGIN OF bar,
         name1 TYPE string,
         name2 TYPE string,
       END OF bar.
TYPES: BEGIN OF foo,
         keyname TYPE bar,
       END OF foo.
DATA result TYPE STANDARD TABLE OF foo WITH DEFAULT KEY.
DATA temp1 TYPE bar.
CLEAR temp1.
temp1-name1 = 'sdfs'.
temp1-name2 = 'sdfsd'.
READ TABLE result WITH KEY keyname = temp1 TRANSPORTING NO FIELDS.`;
    testFix(abap, expected);
  });

  it("infer type, concat", async () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         name TYPE string,
       END OF ty_bar.
DATA name_of_constant TYPE string.
DATA s_foo TYPE ty_bar.
DATA(fullname_of_component) = name_of_constant && '-' && s_foo-name.`;
    const expected = `
TYPES: BEGIN OF ty_bar,
         name TYPE string,
       END OF ty_bar.
DATA name_of_constant TYPE string.
DATA s_foo TYPE ty_bar.
DATA fullname_of_component TYPE string.
fullname_of_component = name_of_constant && '-' && s_foo-name.`;
    testFix(abap, expected);
  });

  it("infer type, VALUE # REF TO", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( VALUE #( ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA temp1 TYPE REF TO lcl.
    CLEAR temp1.
    foo( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("REDUCE, init multiple vars", async () => {
    const abap = `
DATA result TYPE i.
result = REDUCE i(
    INIT first = 0 second = 5
    FOR i = 2 UNTIL i > 4
    NEXT
    first = first + i
    second = 2 ).`;
    const expected = `
DATA result TYPE i.
DATA temp1 TYPE i.
DATA(first) = 0.
DATA(second) = 5.
DATA i TYPE i.
i = 2.
DATA temp2 LIKE sy-index.
temp2 = sy-index.
WHILE NOT i > 4.
  sy-index = temp2.
  first = first + i.
  second = 2.
  i = i + 1.
ENDWHILE.
temp1 = first.
result = temp1.`;
    testFix(abap, expected);
  });

  it("REDUCE with LET", async () => {
    const abap = `
DATA text TYPE string.
text = REDUCE #(
  LET txt_len = strlen( |dfsdfs| ) IN
  INIT foo = ||
  FOR i = 1 UNTIL i > txt_len
  NEXT foo = foo && |sdf| ).`;
    const expected = `
DATA text TYPE string.
DATA temp1 TYPE string.
DATA txt_len TYPE i.
txt_len = strlen( |dfsdfs| ).
DATA(foo) = ||.
DATA i TYPE i.
i = 1.
DATA temp2 LIKE sy-index.
temp2 = sy-index.
WHILE NOT i > txt_len.
  sy-index = temp2.
  foo = foo && |sdf|.
  i = i + 1.
ENDWHILE.
temp1 = foo.
text = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE with LET + FOR", async () => {
    const abap = `
DATA result TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
result = VALUE #(
  LET lv_start = 2 + 2 IN
  FOR i = lv_start UNTIL i > lv_start * 2
  ( lv_start ) ).`;
    const expected = `
DATA result TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA temp1 LIKE result.
CLEAR temp1.
DATA lv_start TYPE i.
lv_start = 2 + 2.
DATA i TYPE i.
i = lv_start.
DATA temp3 LIKE sy-index.
temp3 = sy-index.
WHILE NOT i > lv_start * 2.
  sy-index = temp3.
  INSERT lv_start INTO TABLE temp1.
  i = i + 1.
ENDWHILE.
result = temp1.`;
    testFix(abap, expected);
  });

  it("INSERT internal, non simple", async () => {
    const abap = `
DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
INSERT |sdfsd| INTO TABLE result.`;
    const expected = `
DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA temp1 LIKE LINE OF result.
temp1 = |sdfsd|.
INSERT temp1 INTO TABLE result.`;
    testFix(abap, expected);
  });

  it("REF, simple, inferred", async () => {
    const abap = `
DATA ref TYPE REF TO string.
DATA lv_string TYPE string.
ref = REF #( lv_string ).`;
    const expected = `
DATA ref TYPE REF TO string.
DATA lv_string TYPE string.
GET REFERENCE OF lv_string INTO ref.`;
    testFix(abap, expected);
  });

  it("REF, in method call, inferred", async () => {
    const abap = `
serialize_json( iv_data          = REF #( iv_data )
                iv_compress_json = iv_compress_json ).`;
    const expected = `
DATA(temp1) = REF #( iv_data ).
serialize_json( iv_data          = temp1
                iv_compress_json = iv_compress_json ).`;
    testFix(abap, expected);
  });

  it("REF, simple, inline", async () => {
    const abap = `DATA(temp1) = REF #( iv_data ).`;
    const expected = `GET REFERENCE OF iv_data INTO DATA(temp1).`;
    testFix(abap, expected);
  });

  it("GET REFERINCE INTO inline", async () => {
    const abap = `GET REFERENCE OF iv_data INTO DATA(temp1).`;
    const expected = `DATA temp1 LIKE REF TO iv_data.
GET REFERENCE OF iv_data INTO temp1.`;
    testFix(abap, expected);
  });

  it("GET REFERENCE of a generically typed field symbol INTO inline, REF TO data", async () => {
    const abap = `FORM run.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  GET REFERENCE OF <tab> INTO DATA(temp1).
ENDFORM.`;
    const expected = `FORM run.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  DATA temp1 TYPE REF TO data.
  GET REFERENCE OF <tab> INTO temp1.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("GET REFERENCE of a TYPE any parameter INTO inline, REF TO data", async () => {
    const abap = `FORM run USING iv_data TYPE any.
  GET REFERENCE OF iv_data INTO DATA(temp1).
ENDFORM.`;
    const expected = `FORM run USING iv_data TYPE any.
  DATA temp1 TYPE REF TO data.
  GET REFERENCE OF iv_data INTO temp1.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("GET REFERENCE of a field symbol TYPE c, n, x or p INTO inline, REF TO data", async () => {
    for (const type of ["c", "n", "x", "p"]) {
      const abap = `FORM run.
  FIELD-SYMBOLS <val> TYPE ${type}.
  GET REFERENCE OF <val> INTO DATA(temp1).
ENDFORM.`;
      const expected = `FORM run.
  FIELD-SYMBOLS <val> TYPE ${type}.
  DATA temp1 TYPE REF TO data.
  GET REFERENCE OF <val> INTO temp1.
ENDFORM.`;
      testFix(abap, expected);
    }
  });

  it("GET REFERENCE of a typed field symbol INTO inline, LIKE REF TO", async () => {
    const abap = `FORM run.
  FIELD-SYMBOLS <tab> TYPE string_table.
  GET REFERENCE OF <tab> INTO DATA(temp1).
ENDFORM.`;
    const expected = `FORM run.
  FIELD-SYMBOLS <tab> TYPE string_table.
  DATA temp1 LIKE REF TO <tab>.
  GET REFERENCE OF <tab> INTO temp1.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("REF #( ) of a generically typed field symbol as a method argument", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bind IMPORTING ir TYPE REF TO data.
    CLASS-METHODS go.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bind.
  ENDMETHOD.
  METHOD go.
    FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
    bind( REF #( <tab> ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bind IMPORTING ir TYPE REF TO data.
    CLASS-METHODS go.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bind.
  ENDMETHOD.
  METHOD go.
    FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
    DATA temp1 TYPE REF TO data.
    GET REFERENCE OF <tab> INTO temp1.
bind( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFixAll(abap, expected);
  });

  it("CALL FUNCTION, not simple", async () => {
    const abap = `
CALL FUNCTION 'SCMS_BASE64_ENCODE_STR'
  EXPORTING
    input  = cl_ujt_utility=>string2xstring( lv_json )
  IMPORTING
    output = lv_string.`;
    const expected = `
DATA(temp1) = cl_ujt_utility=>string2xstring( lv_json ).
CALL FUNCTION 'SCMS_BASE64_ENCODE_STR'
  EXPORTING
    input  = temp1
  IMPORTING
    output = lv_string.`;
    testFix(abap, expected);
  });

  it("CALL FUNCTION, not simple, second parameter", async () => {
    const abap = `
CALL FUNCTION 'SCMS_BASE64_ENCODE_STR'
  EXPORTING
    foo    = sdfs
    input  = cl_ujt_utility=>string2xstring( lv_json )
  IMPORTING
    output = lv_string.`;
    const expected = `
DATA(temp1) = cl_ujt_utility=>string2xstring( lv_json ).
CALL FUNCTION 'SCMS_BASE64_ENCODE_STR'
  EXPORTING
    foo    = sdfs
    input  = temp1
  IMPORTING
    output = lv_string.`;
    testFix(abap, expected);
  });

  it("predicate function, matches(), valid in v702, no downport", async () => {
    const issues = await findIssues(`
  IF matches( val = 'foo' regex = 'foo' ).
    WRITE / 'yes'.
  ENDIF.`);
    expect(issues.length).to.equal(0);
  });

  it("superflous VALUE #", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         msgno TYPE i,
       END OF ty.
DATA message_table TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA(message_entry) = VALUE #( message_table[ msgno = 124 ] ).`;
    const expected = `
TYPES: BEGIN OF ty,
         msgno TYPE i,
       END OF ty.
DATA message_table TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA temp1 TYPE ty.
CLEAR temp1.
temp1 = message_table[ msgno = 124 ].
DATA(message_entry) = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE table expression, optional", async () => {
    const abap = `
  DATA lt_prime_numbers TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA input TYPE i.
  DATA result TYPE i.
  result = VALUE i( lt_prime_numbers[ input ] OPTIONAL ).`;
    const expected = `
  DATA lt_prime_numbers TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA input TYPE i.
  DATA result TYPE i.
  DATA temp1 TYPE i.
  CLEAR temp1.
  READ TABLE lt_prime_numbers INTO DATA(temp2) INDEX input.
  IF sy-subrc = 0.
    temp1 = temp2.
  ENDIF.
  result = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE table expression, optional, another", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         ext TYPE i,
         int TYPE i,
       END OF ty_row.
DATA table TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA foo TYPE i.
foo = VALUE #( table[ ext = 2 ]-int OPTIONAL ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         ext TYPE i,
         int TYPE i,
       END OF ty_row.
DATA table TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA foo TYPE i.
DATA temp1 TYPE i.
CLEAR temp1.
READ TABLE table INTO DATA(temp2) WITH KEY ext = 2.
IF sy-subrc = 0.
  temp1 = temp2-int.
ENDIF.
foo = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE table expression, default, index", async () => {
    const abap = `
  DATA lt_prime_numbers TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA input TYPE i.
  DATA result TYPE i.
  result = VALUE i( lt_prime_numbers[ input ] DEFAULT 5 ).`;
    const expected = `
  DATA lt_prime_numbers TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA input TYPE i.
  DATA result TYPE i.
  DATA temp1 TYPE i.
  CLEAR temp1.
  READ TABLE lt_prime_numbers INTO DATA(temp2) INDEX input.
  IF sy-subrc = 0.
    temp1 = temp2.
  ELSE.
    temp1 = 5.
  ENDIF.
  result = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE table expression, default, component", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         ext TYPE i,
         int TYPE string,
       END OF ty_row.
DATA table TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA foo TYPE string.
foo = VALUE #( table[ ext = 2 ]-int DEFAULT \`OK\` ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         ext TYPE i,
         int TYPE string,
       END OF ty_row.
DATA table TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA foo TYPE string.
DATA temp1 TYPE string.
CLEAR temp1.
READ TABLE table INTO DATA(temp2) WITH KEY ext = 2.
IF sy-subrc = 0.
  temp1 = temp2-int.
ELSE.
  temp1 = \`OK\`.
ENDIF.
foo = temp1.`;
    testFix(abap, expected);
  });

  it("VALUE table expression, default, method call only evaluated when not found", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS fallback RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD fallback.
  ENDMETHOD.
ENDCLASS.

FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA(choice) = VALUE string( tab[ 1 ] DEFAULT lcl=>fallback( ) ).
ENDFORM.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS fallback RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD fallback.
  ENDMETHOD.
ENDCLASS.

FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA temp1 TYPE string.
  CLEAR temp1.
  DATA temp2 TYPE string.
  READ TABLE tab INTO temp2 INDEX 1.
  IF sy-subrc = 0.
    temp1 = temp2.
  ELSE.
    temp1 = lcl=>fallback( ).
  ENDIF.
  DATA choice LIKE temp1.
  choice = temp1.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("SQL, INTO field list", async () => {
    const abap = `
SELECT SINGLE foo, bar INTO (@ls_result-foo, @ls_result-bar)
  FROM zfoobar
  WHERE field = @ls_result-field.`;
    const expected = `
SELECT SINGLE foo bar INTO (ls_result-foo, ls_result-bar)
  FROM zfoobar
  WHERE field = ls_result-field.`;
    testFix(abap, expected);
  });

  it("APPEND INITIAL data reference inline, simple", async () => {
    const abap = `
DATA combined_data TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
APPEND INITIAL LINE TO combined_data REFERENCE INTO DATA(combined_values).`;
    const expected = `
DATA combined_data TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA combined_values TYPE REF TO i.
APPEND INITIAL LINE TO combined_data REFERENCE INTO combined_values.`;
    testFix(abap, expected);
  });

  it("APPEND INITIAL data reference inline, structured", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE i,
       END OF ty.
DATA combined_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
APPEND INITIAL LINE TO combined_data REFERENCE INTO DATA(combined_values).`;
    const expected = `
TYPES: BEGIN OF ty,
         foo TYPE i,
       END OF ty.
DATA combined_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA combined_values TYPE REF TO ty.
APPEND INITIAL LINE TO combined_data REFERENCE INTO combined_values.`;
    testFix(abap, expected);
  });

  it("ASSIGN table expression", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
FIELD-SYMBOLS <row> LIKE LINE OF tab.
ASSIGN tab[ 1 ] TO <row>.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
FIELD-SYMBOLS <row> LIKE LINE OF tab.
READ TABLE tab INDEX 1 ASSIGNING <row>.`;
    testFix(abap, expected);
  });

  it("ASSIGN COMPONENT OF STRUCTURE table expression, the component of the row", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         box  TYPE c LENGTH 1,
         name TYPE string,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
FIELD-SYMBOLS <box> TYPE any.
ASSIGN COMPONENT 'BOX' OF STRUCTURE tab[ 2 ] TO <box>.`;
    const expected = `
TYPES: BEGIN OF ty,
         box  TYPE c LENGTH 1,
         name TYPE string,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
FIELD-SYMBOLS <box> TYPE any.
FIELD-SYMBOLS <temp1> TYPE any.
READ TABLE tab INDEX 2 ASSIGNING <temp1>.
IF sy-subrc = 0.
  ASSIGN COMPONENT 'BOX' OF STRUCTURE <temp1> TO <box>.
ENDIF.`;
    testFix(abap, expected);
  });

  it("ASSIGN COMPONENT OF STRUCTURE table expression, field symbol table and a key", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         box  TYPE c LENGTH 1,
         name TYPE string,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
FIELD-SYMBOLS <tab> LIKE tab.
FIELD-SYMBOLS <box> TYPE any.
ASSIGN tab TO <tab>.
ASSIGN COMPONENT 'BOX' OF STRUCTURE <tab>[ name = 'A' ] TO <box>.`;
    const expected = `
TYPES: BEGIN OF ty,
         box  TYPE c LENGTH 1,
         name TYPE string,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
FIELD-SYMBOLS <tab> LIKE tab.
FIELD-SYMBOLS <box> TYPE any.
ASSIGN tab TO <tab>.
FIELD-SYMBOLS <temp1> TYPE any.
READ TABLE <tab> WITH KEY name = 'A' ASSIGNING <temp1>.
IF sy-subrc = 0.
  ASSIGN COMPONENT 'BOX' OF STRUCTURE <temp1> TO <box>.
ENDIF.`;
    testFix(abap, expected);
  });

  it("lower case INTO", async () => {
    const abap = `
data initial_numbers type standard table of i with default key.
LOOP AT initial_numbers REFERENCE into DATA(line).

ENDLOOP.`;
    const expected = `
data initial_numbers type standard table of i with default key.
DATA temp1 LIKE LINE OF initial_numbers.
DATA line LIKE REF TO temp1.
LOOP AT initial_numbers REFERENCE into line.

ENDLOOP.`;
    testFix(abap, expected);
  });

  it("simple CORRESPONDING", async () => {
    const abap = `
TYPES: BEGIN OF foo,
         bar TYPE i,
       END OF foo.
DATA foo1 TYPE foo.
DATA foo2 TYPE foo.
foo1 = CORRESPONDING #( foo2 ).`;
    const expected = `
TYPES: BEGIN OF foo,
         bar TYPE i,
       END OF foo.
DATA foo1 TYPE foo.
DATA foo2 TYPE foo.
MOVE-CORRESPONDING foo2 TO foo1.`;
    testFix(abap, expected);
  });

  it("ASSIGN table expression, by component", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         field TYPE i,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
ASSIGN tab[ field = 5 ] TO FIELD-SYMBOL(<fs>).
WRITE sy-subrc.
WRITE sy-tabix.`;
    const expected = `
TYPES: BEGIN OF ty,
         field TYPE i,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
READ TABLE tab WITH KEY field = 5 ASSIGNING FIELD-SYMBOL(<fs>).
WRITE sy-subrc.
WRITE sy-tabix.`;
    testFix(abap, expected);
  });

  it("LOOP AT GROUP BY, REFERENCE INTO", async () => {
    const abap = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
LOOP AT initial_numbers REFERENCE INTO DATA(initial_number)
    GROUP BY ( key = initial_number->group  count = GROUP SIZE )
    ASCENDING
    REFERENCE INTO DATA(group_key).
  WRITE / group_key->count.
  LOOP AT GROUP group_key REFERENCE INTO DATA(group_item).
    WRITE / group_key->count.
  ENDLOOP.
  WRITE / group_key->count.
ENDLOOP.`;
    const expected = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
TYPES: BEGIN OF group_keytype,
         key TYPE initial_numbers_type-group,
         count TYPE i,
         items LIKE initial_numbers,
       END OF group_keytype.
DATA group_keytab TYPE STANDARD TABLE OF group_keytype WITH DEFAULT KEY.
DATA temp1 LIKE LINE OF group_keytab.
LOOP AT initial_numbers REFERENCE INTO DATA(initial_number).
READ TABLE group_keytab ASSIGNING FIELD-SYMBOL(<temp2>) WITH KEY key = initial_number->group.
IF sy-subrc = 0.
  <temp2>-count = <temp2>-count + 1.
  INSERT initial_number->* INTO TABLE <temp2>-items.
ELSE.
  CLEAR temp1.
  temp1-key = initial_number->group.
  temp1-count = 1.
  INSERT initial_number->* INTO TABLE temp1-items.
  INSERT temp1 INTO TABLE group_keytab.
ENDIF.
ENDLOOP.
LOOP AT group_keytab REFERENCE INTO DATA(group_key).
  WRITE / group_key->count.
  LOOP AT group_key->items REFERENCE INTO DATA(group_item).
    WRITE / group_key->count.
  ENDLOOP.
  WRITE / group_key->count.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("LOOP AT GROUP BY, REFERENCE INTO, GROUP INDEX", async () => {
    const abap = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
APPEND INITIAL LINE TO initial_numbers.
LOOP AT initial_numbers REFERENCE INTO DATA(initial_number)
    GROUP BY ( key = initial_number->group  index = GROUP INDEX )
    ASCENDING
    REFERENCE INTO DATA(group_key).
  WRITE / group_key->index.
  LOOP AT GROUP group_key REFERENCE INTO DATA(group_item).
    WRITE / group_key->index.
  ENDLOOP.
  WRITE / group_key->index.
ENDLOOP.`;
    const expected = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
APPEND INITIAL LINE TO initial_numbers.
TYPES: BEGIN OF group_keytype,
         key TYPE initial_numbers_type-group,
         index TYPE i,
         items LIKE initial_numbers,
       END OF group_keytype.
DATA group_keytab TYPE STANDARD TABLE OF group_keytype WITH DEFAULT KEY.
DATA temp1 LIKE LINE OF group_keytab.
LOOP AT initial_numbers REFERENCE INTO DATA(initial_number).
DATA(temp3) = sy-tabix.
READ TABLE group_keytab ASSIGNING FIELD-SYMBOL(<temp2>) WITH KEY key = initial_number->group.
IF sy-subrc = 0.
  INSERT initial_number->* INTO TABLE <temp2>-items.
ELSE.
  CLEAR temp1.
  temp1-key = initial_number->group.
  temp1-index = temp3.
  INSERT initial_number->* INTO TABLE temp1-items.
  INSERT temp1 INTO TABLE group_keytab.
ENDIF.
ENDLOOP.
LOOP AT group_keytab REFERENCE INTO DATA(group_key).
  WRITE / group_key->index.
  LOOP AT group_key->items REFERENCE INTO DATA(group_item).
    WRITE / group_key->index.
  ENDLOOP.
  WRITE / group_key->index.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("LOOP AT GROUP BY, INTO DATA", async () => {
    const abap = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
APPEND INITIAL LINE TO initial_numbers.
LOOP AT initial_numbers INTO DATA(number)
                        GROUP BY number-group
                        INTO DATA(groups).
  LOOP AT GROUP groups INTO DATA(group).
    WRITE / group-group.
  ENDLOOP.
ENDLOOP.`;
    const expected = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
APPEND INITIAL LINE TO initial_numbers.
TYPES: BEGIN OF groupstype,
         group TYPE initial_numbers_type-group,
         items LIKE initial_numbers,
       END OF groupstype.
DATA groupstab TYPE STANDARD TABLE OF groupstype WITH DEFAULT KEY.
DATA temp1 LIKE LINE OF groupstab.
LOOP AT initial_numbers INTO DATA(number).
READ TABLE groupstab ASSIGNING FIELD-SYMBOL(<temp2>) WITH KEY group = number-group.
IF sy-subrc = 0.
  INSERT number INTO TABLE <temp2>-items.
ELSE.
  CLEAR temp1.
  temp1-group = number-group.
  INSERT number INTO TABLE temp1-items.
  INSERT temp1 INTO TABLE groupstab.
ENDIF.
ENDLOOP.
LOOP AT groupstab INTO DATA(groups).
  LOOP AT groups-items INTO DATA(group).
    WRITE / group-group.
  ENDLOOP.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("LOOP AT GROUP BY, ASSIGNING", async () => {
    const abap = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
APPEND INITIAL LINE TO initial_numbers.
LOOP AT initial_numbers ASSIGNING FIELD-SYMBOL(<number>)
                        GROUP BY <number>-group
                        ASSIGNING FIELD-SYMBOL(<groups>).
  LOOP AT GROUP <groups> ASSIGNING FIELD-SYMBOL(<group>).
    WRITE / <group>-group.
  ENDLOOP.
ENDLOOP.`;
    const expected = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
APPEND INITIAL LINE TO initial_numbers.
TYPES: BEGIN OF _groups_type,
         group TYPE initial_numbers_type-group,
         items LIKE initial_numbers,
       END OF _groups_type.
DATA _groups_tab TYPE STANDARD TABLE OF _groups_type WITH DEFAULT KEY.
DATA temp1 LIKE LINE OF _groups_tab.
LOOP AT initial_numbers ASSIGNING FIELD-SYMBOL(<number>).
READ TABLE _groups_tab ASSIGNING FIELD-SYMBOL(<temp2>) WITH KEY group = <number>-group.
IF sy-subrc = 0.
  INSERT <number> INTO TABLE <temp2>-items.
ELSE.
  CLEAR temp1.
  temp1-group = <number>-group.
  INSERT <number> INTO TABLE temp1-items.
  INSERT temp1 INTO TABLE _groups_tab.
ENDIF.
ENDLOOP.
LOOP AT _groups_tab ASSIGNING FIELD-SYMBOL(<groups>).
  LOOP AT <groups>-items ASSIGNING FIELD-SYMBOL(<group>).
    WRITE / <group>-group.
  ENDLOOP.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("RANGE OF", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_range TYPE RANGE OF i.
    METHODS foo IMPORTING bar TYPE ty_range.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( VALUE #( ( low = 2 sign = 'I' option = 'EQ' ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_range TYPE RANGE OF i.
    METHODS foo IMPORTING bar TYPE ty_range.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA temp1 TYPE lcl=>ty_range.
    CLEAR temp1.
    DATA temp2 LIKE LINE OF temp1.
    temp2-low = 2.
    temp2-sign = 'I'.
    temp2-option = 'EQ'.
    INSERT temp2 INTO TABLE temp1.
    foo( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("FOR INDEX INTO", async () => {
    const abap = `
TYPES inttab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA alphas TYPE inttab.
DATA lv_index TYPE i.

APPEND 2 TO alphas.
APPEND 2 TO alphas.

DATA(indexes) = VALUE inttab(
  FOR a IN alphas INDEX INTO i
  ( i ) ).

LOOP AT indexes INTO lv_index.
  WRITE / lv_index.
ENDLOOP.`;
    const expected = `
TYPES inttab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA alphas TYPE inttab.
DATA lv_index TYPE i.

APPEND 2 TO alphas.
APPEND 2 TO alphas.

DATA temp1 TYPE inttab.
CLEAR temp1.
LOOP AT alphas INTO DATA(a).
  DATA(i) = sy-tabix.
  INSERT i INTO TABLE temp1.
ENDLOOP.
DATA(indexes) = temp1.

LOOP AT indexes INTO lv_index.
  WRITE / lv_index.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("FOR INDEX INTO, field symbol", async () => {
    const abap = `
TYPES inttab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA alphas TYPE inttab.
DATA lv_index TYPE i.

APPEND 2 TO alphas.
APPEND 3 TO alphas.

DATA(indexes) = VALUE inttab(
  FOR <a> IN alphas INDEX INTO i
  ( <a> ) ).

LOOP AT indexes INTO lv_index.
  WRITE / lv_index.
ENDLOOP.`;
    const expected = `
TYPES inttab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA alphas TYPE inttab.
DATA lv_index TYPE i.

APPEND 2 TO alphas.
APPEND 3 TO alphas.

DATA temp1 TYPE inttab.
CLEAR temp1.
LOOP AT alphas ASSIGNING FIELD-SYMBOL(<a>).
  DATA(i) = sy-tabix.
  INSERT <a> INTO TABLE temp1.
ENDLOOP.
DATA(indexes) = temp1.

LOOP AT indexes INTO lv_index.
  WRITE / lv_index.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("FOR FROM TO", async () => {
    const abap = `
TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA tab TYPE ty.
DO 5 TIMES.
  APPEND sy-index TO tab.
ENDDO.
DATA(sdf) = VALUE ty( FOR row IN tab FROM 2 TO 3 ( row ) ).
ASSERT lines( sdf ) = 2.`;
    const expected = `
TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA tab TYPE ty.
DO 5 TIMES.
  APPEND sy-index TO tab.
ENDDO.
DATA temp1 TYPE ty.
CLEAR temp1.
LOOP AT tab INTO DATA(row) FROM 2 TO 3.
  INSERT row INTO TABLE temp1.
ENDLOOP.
DATA(sdf) = temp1.
ASSERT lines( sdf ) = 2.`;
    testFix(abap, expected);
  });

  it("FOR INDEX INTO USING KEY FROM TO", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE ty_tab( FOR row IN t INDEX INTO i USING KEY s FROM 2 TO 3 ( n = i ) ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
LOOP AT t INTO DATA(row) USING KEY s FROM 2 TO 3.
  DATA(i) = sy-tabix.
  DATA temp2 LIKE LINE OF temp1.
  temp2-n = i.
  INSERT temp2 INTO TABLE temp1.
ENDLOOP.
u = temp1.`;
    testFix(abap, expected);
  });

  it("FOR FROM TO, USING KEY and INDEX INTO behind them", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE ty_tab( FOR row IN t FROM 2 USING KEY s TO 3 INDEX INTO i ( n = i ) ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
LOOP AT t INTO DATA(row) USING KEY s FROM 2 TO 3.
  DATA(i) = sy-tabix.
  DATA temp2 LIKE LINE OF temp1.
  temp2-n = i.
  INSERT temp2 INTO TABLE temp1.
ENDLOOP.
u = temp1.`;
    testFix(abap, expected);
  });

  it("FOR FROM STEP, field symbol", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE ty_tab( FOR <row> IN t FROM 2 STEP 2 ( <row> ) ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
LOOP AT t ASSIGNING FIELD-SYMBOL(<row>) FROM 2 STEP 2.
  INSERT <row> INTO TABLE temp1.
ENDLOOP.
u = temp1.`;
    testFix(abap, expected);
  });

  it("INSERT VALUE INTO TABL REF", async () => {
    const abap = `
TYPES: BEGIN OF aggregated_data_type,
         count TYPE i,
       END OF aggregated_data_type.
DATA aggregated_data TYPE STANDARD TABLE OF aggregated_data_type WITH DEFAULT KEY.
DATA row LIKE LINE OF aggregated_data.
INSERT row INTO TABLE aggregated_data REFERENCE INTO DATA(aggregated_data_row).`;
    const expected = `
TYPES: BEGIN OF aggregated_data_type,
         count TYPE i,
       END OF aggregated_data_type.
DATA aggregated_data TYPE STANDARD TABLE OF aggregated_data_type WITH DEFAULT KEY.
DATA row LIKE LINE OF aggregated_data.
DATA aggregated_data_row TYPE REF TO aggregated_data_type.
INSERT row INTO TABLE aggregated_data REFERENCE INTO aggregated_data_row.`;
    testFix(abap, expected);
  });

  it("FOR GROUPS, additions and expression as the group key", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE ty_tab( FOR GROUPS g OF a IN t INDEX INTO i USING KEY s FROM 2 TO 3 GROUP BY a-n MOD 2 ( n = g + i ) ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
LOOP AT t INTO DATA(a) USING KEY s FROM 2 TO 3 GROUP BY a-n MOD 2 INTO DATA(g).
  DATA(i) = sy-tabix.
  DATA temp2 LIKE LINE OF temp1.
  temp2-n = g + i.
  INSERT temp2 INTO TABLE temp1.
ENDLOOP.
u = temp1.`;
    testFix(abap, expected);
  });

  it("FOR GROUPS, no group name", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE ty_tab( FOR GROUPS OF a IN t GROUP BY a-n ( n = a-n ) ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
LOOP AT t INTO DATA(a) GROUP BY a-n.
  DATA temp2 LIKE LINE OF temp1.
  temp2-n = a-n.
  INSERT temp2 INTO TABLE temp1.
ENDLOOP.
u = temp1.`;
    testFix(abap, expected);
  });

  it("FOR GROUPS", async () => {
    const abap = `
TYPES: BEGIN OF initial_numbers_type,
         group TYPE group,
       END OF initial_numbers_type.
TYPES initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.

DATA initial_numbers TYPE initial_numbers.
DATA row LIKE LINE OF initial_numbers.

row-group = 2.
APPEND row TO initial_numbers.
APPEND row TO initial_numbers.

DATA(sdf) = VALUE initial_numbers(
         FOR GROUPS grouping_group OF initial_line IN initial_numbers
         GROUP BY ( group = initial_line-group )
         ( group = grouping_group-group
         ) ).
ASSERT lines( sdf ) = 1.`;
    const expected = `
TYPES: BEGIN OF initial_numbers_type,
         group TYPE group,
       END OF initial_numbers_type.
TYPES initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.

DATA initial_numbers TYPE initial_numbers.
DATA row LIKE LINE OF initial_numbers.

row-group = 2.
APPEND row TO initial_numbers.
APPEND row TO initial_numbers.

DATA temp1 TYPE initial_numbers.
CLEAR temp1.
LOOP AT initial_numbers INTO DATA(initial_line) GROUP BY ( group = initial_line-group ) INTO DATA(grouping_group).
  DATA temp2 LIKE LINE OF temp1.
  temp2-group = grouping_group-group.
  INSERT temp2 INTO TABLE temp1.
ENDLOOP.
DATA(sdf) = temp1.
ASSERT lines( sdf ) = 1.`;
    testFix(abap, expected);
  });

  it.skip("REDUCE FOR GROUPS", async () => {
    const abap = `
TYPES: BEGIN OF aggregated_data_type,
         group TYPE i,
       END OF aggregated_data_type.
TYPES aggregated_data TYPE STANDARD TABLE OF aggregated_data_type WITH DEFAULT KEY.
DATA aggregated_data TYPE aggregated_data.
DATA initial_numbers TYPE aggregated_data.
aggregated_data = REDUCE aggregated_data(
  INIT aggregated = VALUE aggregated_data( )
       data = VALUE aggregated_data_type( )
  FOR GROUPS group_key OF wa IN initial_numbers
    GROUP BY wa-group ASCENDING
  NEXT data = VALUE #( group = group_key )
       aggregated = VALUE #( BASE aggregated ( data ) ) ).`;
    const expected = `
sdfds`;
    testFix(abap, expected);
  });

  it("LOOP INTO GROUP BY keys", async () => {
    const abap = `
TYPES: BEGIN OF initial_numbers_type,
         group TYPE group,
       END OF initial_numbers_type.
TYPES initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
DATA initial_numbers TYPE initial_numbers.
DATA row LIKE LINE OF initial_numbers.
row-group = 2.
APPEND row TO initial_numbers.
APPEND row TO initial_numbers.
LOOP AT initial_numbers INTO DATA(initial_line) GROUP BY ( group = initial_line-group ) INTO DATA(grouping_group).

ENDLOOP.`;
    const expected = `
TYPES: BEGIN OF initial_numbers_type,
         group TYPE group,
       END OF initial_numbers_type.
TYPES initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
DATA initial_numbers TYPE initial_numbers.
DATA row LIKE LINE OF initial_numbers.
row-group = 2.
APPEND row TO initial_numbers.
APPEND row TO initial_numbers.
TYPES: BEGIN OF grouping_grouptype,
         group TYPE initial_numbers_type-group,
         items LIKE initial_numbers,
       END OF grouping_grouptype.
DATA grouping_grouptab TYPE STANDARD TABLE OF grouping_grouptype WITH DEFAULT KEY.
DATA temp1 LIKE LINE OF grouping_grouptab.
LOOP AT initial_numbers INTO DATA(initial_line).
READ TABLE grouping_grouptab ASSIGNING FIELD-SYMBOL(<temp2>) WITH KEY group = initial_line-group.
IF sy-subrc = 0.
  INSERT initial_line INTO TABLE <temp2>-items.
ELSE.
  CLEAR temp1.
  temp1-group = initial_line-group.
  INSERT initial_line INTO TABLE temp1-items.
  INSERT temp1 INTO TABLE grouping_grouptab.
ENDIF.
ENDLOOP.
LOOP AT grouping_grouptab INTO DATA(grouping_group).

ENDLOOP.`;
    testFix(abap, expected);
  });

  it("LOOP INTO GROUP BY keys, REDUCE FOR IN GROUP", async () => {
    const abap = `
  DATA(sdf) = REDUCE i(
    INIT subtotal = 0
    FOR group_line IN GROUP grouping_group
    NEXT subtotal = subtotal + group_line-group ).
  WRITE / sdf.`;
    const expected = `
  DATA temp1 TYPE i.
  DATA(subtotal) = 0.
  LOOP AT grouping_group-items INTO DATA(group_line).
    subtotal = subtotal + group_line-group.
  ENDLOOP.
  temp1 = subtotal.
  DATA(sdf) = temp1.
  WRITE / sdf.`;
    testFix(abap, expected);
  });

  it("VALUE BASE FOR GROUPS GROUP BY GROUP SIZE", async () => {
    const abap = `
    aggregated_data = VALUE aggregated_data(
      BASE aggregated_data
      FOR GROUPS ls_group OF ls_numgrp IN initial_numbers
      GROUP BY ( group = ls_numgrp-group  count = GROUP SIZE )
      ( ) ).`;
    const expected = `
    DATA temp1 TYPE aggregated_data.
    CLEAR temp1.
    temp1 = aggregated_data.
    LOOP AT initial_numbers INTO DATA(ls_numgrp) GROUP BY ( group = ls_numgrp-group count = GROUP SIZE ) INTO DATA(ls_group).
      DATA temp2 LIKE LINE OF temp1.
      INSERT temp2 INTO TABLE temp1.
    ENDLOOP.
    aggregated_data = temp1.`;
    testFix(abap, expected);
  });

  it("REDUCE, infer type", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
APPEND INITIAL LINE TO tab.
APPEND INITIAL LINE TO tab.
DATA(sdf) = REDUCE #(
  INIT subtotal = 0
  FOR row IN tab
  NEXT subtotal = subtotal + 1 ).
ASSERT sdf = 2.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
APPEND INITIAL LINE TO tab.
APPEND INITIAL LINE TO tab.
DATA temp1 TYPE i.
DATA(subtotal) = 0.
LOOP AT tab INTO DATA(row).
  subtotal = subtotal + 1.
ENDLOOP.
temp1 = subtotal.
DATA(sdf) = temp1.
ASSERT sdf = 2.`;
    testFix(abap, expected);
  });

  it("Basic structured VALUE", async () => {
// note: ABAP does not evaluate the VALUE as an expression and then assigns it
// each part of the expression is executed separately
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
         field2 TYPE i,
       END OF ty.
DATA dat TYPE ty.
dat = VALUE #(
  field1 = 2
  field2 = 7 ).`;
    const expected = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
         field2 TYPE i,
       END OF ty.
DATA dat TYPE ty.
CLEAR dat.
dat-field1 = 2.
dat-field2 = 7.`;
    testFix(abap, expected);
  });

  it("REF table expression, step 1", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA temp1 TYPE REF TO ty.
APPEND INITIAL LINE TO aggregated_data.
temp1 = REF #( aggregated_data[ group = 0 ] ).`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA temp1 TYPE REF TO ty.
APPEND INITIAL LINE TO aggregated_data.
ASSIGN aggregated_data[ group = 0 ] TO FIELD-SYMBOL(<temp2>).
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
GET REFERENCE OF <temp2> INTO temp1.`;
    testFix(abap, expected);
  });

  it("REF table expression, step 2", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA temp1 TYPE REF TO ty.
APPEND INITIAL LINE TO aggregated_data.
ASSIGN aggregated_data[ group = 0 ] TO FIELD-SYMBOL(<temp2>).
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
GET REFERENCE OF <temp2> INTO temp1.`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA temp1 TYPE REF TO ty.
APPEND INITIAL LINE TO aggregated_data.
READ TABLE aggregated_data WITH KEY group = 0 ASSIGNING FIELD-SYMBOL(<temp2>).
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
GET REFERENCE OF <temp2> INTO temp1.`;
    testFix(abap, expected);
  });

  it("REF table expression OPTIONAL, initial when the row is not found", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA ref TYPE REF TO ty.
ref = REF #( aggregated_data[ group = 0 ] OPTIONAL ).`;
    const step = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA ref TYPE REF TO ty.
ASSIGN aggregated_data[ group = 0 ] TO FIELD-SYMBOL(<temp1>).
IF sy-subrc = 0.
  GET REFERENCE OF <temp1> INTO ref.
ELSE.
  CLEAR ref.
ENDIF.`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA ref TYPE REF TO ty.
FIELD-SYMBOLS <temp1> TYPE ty.
READ TABLE aggregated_data WITH KEY group = 0 ASSIGNING <temp1>.
IF sy-subrc = 0.
  GET REFERENCE OF <temp1> INTO ref.
ELSE.
  CLEAR ref.
ENDIF.`;
    testFix(abap, step);
    testFixAll(abap, expected);
  });

  it("REF table expression OPTIONAL, inline declaration in a loop", async () => {
    const abap = `
FORM run.
  TYPES: BEGIN OF ty,
           group TYPE i,
         END OF ty.
  DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
  DO 2 TIMES.
    DATA(ref) = REF #( aggregated_data[ sy-index ] OPTIONAL ).
  ENDDO.
ENDFORM.`;
    const expected = `
FORM run.
  TYPES: BEGIN OF ty,
           group TYPE i,
         END OF ty.
  DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
  DO 2 TIMES.
    FIELD-SYMBOLS <temp1> TYPE ty.
    READ TABLE aggregated_data INDEX sy-index ASSIGNING <temp1>.
    IF sy-subrc = 0.
      DATA ref LIKE REF TO <temp1>.
      GET REFERENCE OF <temp1> INTO ref.
    ELSE.
      CLEAR ref.
    ENDIF.
  ENDDO.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("REF table expression OPTIONAL, component of the row", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA ref TYPE REF TO i.
ref = REF #( aggregated_data[ group = 0 ]-group OPTIONAL ).`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA ref TYPE REF TO i.
FIELD-SYMBOLS <temp1> TYPE ty.
READ TABLE aggregated_data WITH KEY group = 0 ASSIGNING <temp1>.
IF sy-subrc = 0.
  GET REFERENCE OF <temp1>-group INTO ref.
ELSE.
  CLEAR ref.
ENDIF.`;
    testFixAll(abap, expected);
  });

  it("REF table expression OPTIONAL, chained table expressions", async () => {
    const abap = `
TYPES: BEGIN OF ty_sub,
         name TYPE string,
       END OF ty_sub.
TYPES: BEGIN OF ty,
         group TYPE i,
         subs  TYPE STANDARD TABLE OF ty_sub WITH DEFAULT KEY,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA ref TYPE REF TO ty_sub.
ref = REF #( aggregated_data[ group = 0 ]-subs[ 1 ] OPTIONAL ).`;
    const expected = `
TYPES: BEGIN OF ty_sub,
         name TYPE string,
       END OF ty_sub.
TYPES: BEGIN OF ty,
         group TYPE i,
         subs  TYPE STANDARD TABLE OF ty_sub WITH DEFAULT KEY,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA ref TYPE REF TO ty_sub.
FIELD-SYMBOLS <temp1> TYPE ty.
READ TABLE aggregated_data WITH KEY group = 0 ASSIGNING <temp1>.
IF sy-subrc = 0.
  FIELD-SYMBOLS <temp2> TYPE ty_sub.
  READ TABLE <temp1>-subs INDEX 1 ASSIGNING <temp2>.
  IF sy-subrc = 0.
    GET REFERENCE OF <temp2> INTO ref.
  ELSE.
    CLEAR ref.
  ENDIF.
ELSE.
  CLEAR ref.
ENDIF.`;
    testFixAll(abap, expected);
  });

  it("REF table expression OPTIONAL, not a simple move", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
IF REF #( aggregated_data[ group = 0 ] OPTIONAL ) IS INITIAL.
ENDIF.`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
FIELD-SYMBOLS <temp1> TYPE ty.
READ TABLE aggregated_data WITH KEY group = 0 ASSIGNING <temp1>.
IF sy-subrc = 0.
  DATA temp1 LIKE REF TO <temp1>.
  GET REFERENCE OF <temp1> INTO temp1.
ELSE.
  CLEAR temp1.
ENDIF.
IF temp1 IS INITIAL.
ENDIF.`;
    testFixAll(abap, expected);
  });

  it("REDUCE, sequencing", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE tytab.
DATA initial_numbers TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
APPEND 2 TO initial_numbers.
APPEND 3 TO initial_numbers.
DATA temp1 TYPE tytab.
CLEAR temp1.
aggregated_data = REDUCE tytab(
  INIT aggregated = temp1
  FOR row IN initial_numbers
  NEXT aggregated = VALUE #( BASE aggregated ( group = row ) ) ).`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE tytab.
DATA initial_numbers TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
APPEND 2 TO initial_numbers.
APPEND 3 TO initial_numbers.
DATA temp1 TYPE tytab.
CLEAR temp1.
DATA temp2 TYPE tytab.
DATA(aggregated) = temp1.
LOOP AT initial_numbers INTO DATA(row).
  aggregated = VALUE #( BASE aggregated ( group = row ) ).
ENDLOOP.
temp2 = aggregated.
aggregated_data = temp2.`;
    testFix(abap, expected);
  });

  it("REDUCE, group by", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE tytab.
DATA initial_numbers TYPE tytab.
aggregated_data = REDUCE tytab(
  INIT aggregated = VALUE tytab(  )
  data = VALUE ty( )
  FOR GROUPS group_key OF wa IN initial_numbers GROUP BY wa-group ASCENDING
  NEXT data = VALUE #( group = group_key )
       aggregated = VALUE #( BASE aggregated ( data ) ) ).`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE tytab.
DATA initial_numbers TYPE tytab.
DATA temp1 TYPE tytab.
DATA(aggregated) = VALUE tytab( ).
DATA(data) = VALUE ty( ).
LOOP AT initial_numbers INTO DATA(wa) GROUP BY wa-group ASCENDING INTO DATA(group_key).
  data = VALUE #( group = group_key ).
  aggregated = VALUE #( BASE aggregated ( data ) ).
ENDLOOP.
temp1 = aggregated.
aggregated_data = temp1.`;
    testFix(abap, expected);
  });

  it("REDUCE, group by, field symbol 1", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE tytab.
DATA initial_numbers TYPE tytab.
aggregated_data = REDUCE tytab(
  INIT aggregated = VALUE tytab(  )
  data = VALUE ty( )
  FOR GROUPS group_key OF <wa> IN initial_numbers GROUP BY <wa>-group ASCENDING
  NEXT data = VALUE #( group = group_key )
       aggregated = VALUE #( BASE aggregated ( data ) ) ).`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE tytab.
DATA initial_numbers TYPE tytab.
DATA temp1 TYPE tytab.
DATA(aggregated) = VALUE tytab( ).
DATA(data) = VALUE ty( ).
LOOP AT initial_numbers ASSIGNING FIELD-SYMBOL(<wa>) GROUP BY <wa>-group ASCENDING INTO DATA(group_key).
  data = VALUE #( group = group_key ).
  aggregated = VALUE #( BASE aggregated ( data ) ).
ENDLOOP.
temp1 = aggregated.
aggregated_data = temp1.`;
    testFix(abap, expected);
  });

  it("REDUCE, group by, field symbol 2", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE tytab.
DATA initial_numbers TYPE tytab.
aggregated_data = REDUCE tytab(
  INIT aggregated = VALUE tytab(  )
  data = VALUE ty( )
  FOR GROUPS <group_key> OF wa IN initial_numbers GROUP BY wa-group ASCENDING
  NEXT data = VALUE #( group = <group_key> )
       aggregated = VALUE #( BASE aggregated ( data ) ) ).`;
    const expected = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE tytab.
DATA initial_numbers TYPE tytab.
DATA temp1 TYPE tytab.
DATA(aggregated) = VALUE tytab( ).
DATA(data) = VALUE ty( ).
LOOP AT initial_numbers INTO DATA(wa) GROUP BY wa-group ASCENDING ASSIGNING FIELD-SYMBOL(<group_key>).
  data = VALUE #( group = <group_key> ).
  aggregated = VALUE #( BASE aggregated ( data ) ).
ENDLOOP.
temp1 = aggregated.
aggregated_data = temp1.`;
    testFix(abap, expected);
  });

  it.skip("FOR loops, identical variable names, step 1", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
APPEND 2 TO tab.
WRITE / REDUCE i( INIT s = 0 FOR g IN tab NEXT s = s + g ).
WRITE / REDUCE i( INIT s = 0 FOR g IN tab NEXT s = s + g ).`;
    const expected = ``;
    testFix(abap, expected);
  });

  it("Class scoped types & type inference", async () => {
    const abap = `
CLASS zcl_itab_aggregation DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES group TYPE c LENGTH 1.
    TYPES: BEGIN OF initial_numbers_type,
             number TYPE i,
           END OF initial_numbers_type,
           initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
    TYPES: BEGIN OF aggregated_data_type,
             min     TYPE i,
           END OF aggregated_data_type,
           aggregated_data TYPE STANDARD TABLE OF aggregated_data_type WITH DEFAULT KEY.
    METHODS perform_aggregation
      IMPORTING
        initial_numbers        TYPE initial_numbers
      RETURNING
        VALUE(aggregated_data) TYPE aggregated_data.
ENDCLASS.

CLASS zcl_itab_aggregation IMPLEMENTATION.
  METHOD perform_aggregation.
    FIELD-SYMBOLS <fs_ini_numbers> LIKE LINE OF initial_numbers.
    FIELD-SYMBOLS <temp1> LIKE LINE OF aggregated_data.
    LOOP AT initial_numbers ASSIGNING <fs_ini_numbers>.
      WRITE COND #(
        WHEN <fs_ini_numbers>-number < 2
        THEN <fs_ini_numbers>-number
        ELSE 3 ).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS zcl_itab_aggregation DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES group TYPE c LENGTH 1.
    TYPES: BEGIN OF initial_numbers_type,
             number TYPE i,
           END OF initial_numbers_type,
           initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
    TYPES: BEGIN OF aggregated_data_type,
             min     TYPE i,
           END OF aggregated_data_type,
           aggregated_data TYPE STANDARD TABLE OF aggregated_data_type WITH DEFAULT KEY.
    METHODS perform_aggregation
      IMPORTING
        initial_numbers        TYPE initial_numbers
      RETURNING
        VALUE(aggregated_data) TYPE aggregated_data.
ENDCLASS.

CLASS zcl_itab_aggregation IMPLEMENTATION.
  METHOD perform_aggregation.
    FIELD-SYMBOLS <fs_ini_numbers> LIKE LINE OF initial_numbers.
    FIELD-SYMBOLS <temp1> LIKE LINE OF aggregated_data.
    LOOP AT initial_numbers ASSIGNING <fs_ini_numbers>.
      DATA temp1 TYPE zcl_itab_aggregation=>initial_numbers_type-number.
      IF <fs_ini_numbers>-number < 2.
        temp1 = <fs_ini_numbers>-number.
      ELSE.
        temp1 = 3.
      ENDIF.
      WRITE temp1.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("GROUP BY multiple fields", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         artist_id TYPE i,
         album_id  TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty.
DATA songs TYPE tytab.
LOOP AT songs ASSIGNING FIELD-SYMBOL(<songs>)
  GROUP BY ( artist = <songs>-artist_id
             album = <songs>-album_id )
  ASCENDING
  ASSIGNING FIELD-SYMBOL(<group>).
ENDLOOP.`;
    const expected = `
TYPES: BEGIN OF ty,
         artist_id TYPE i,
         album_id  TYPE i,
       END OF ty.
TYPES tytab TYPE STANDARD TABLE OF ty.
DATA songs TYPE tytab.
TYPES: BEGIN OF _group_type,
         artist TYPE ty-artist_id,
         album TYPE ty-album_id,
         items LIKE songs,
       END OF _group_type.
DATA _group_tab TYPE STANDARD TABLE OF _group_type WITH DEFAULT KEY.
DATA temp1 LIKE LINE OF _group_tab.
LOOP AT songs ASSIGNING FIELD-SYMBOL(<songs>).
READ TABLE _group_tab ASSIGNING FIELD-SYMBOL(<temp2>) WITH KEY artist = <songs>-artist_id album = <songs>-album_id.
IF sy-subrc = 0.
  INSERT <songs> INTO TABLE <temp2>-items.
ELSE.
  CLEAR temp1.
  temp1-artist = <songs>-artist_id.
  temp1-album = <songs>-album_id.
  INSERT <songs> INTO TABLE temp1-items.
  INSERT temp1 INTO TABLE _group_tab.
ENDIF.
ENDLOOP.
LOOP AT _group_tab ASSIGNING FIELD-SYMBOL(<group>).
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("ASSIGN, fieldchain table expression", async () => {
    const abap = `
TYPES: BEGIN OF album_song_nested_type,
         foo TYPE i,
       END OF album_song_nested_type.
TYPES: BEGIN OF artist_album_nested_type,
         albums TYPE STANDARD TABLE OF album_song_nested_type WITH DEFAULT KEY,
       END OF artist_album_nested_type.
DATA nested_artist TYPE REF TO artist_album_nested_type.
FIELD-SYMBOLS <temp1> TYPE album_song_nested_type.
ASSIGN nested_artist->albums[ 2 ] TO <temp1>.`;
    const expected = `
TYPES: BEGIN OF album_song_nested_type,
         foo TYPE i,
       END OF album_song_nested_type.
TYPES: BEGIN OF artist_album_nested_type,
         albums TYPE STANDARD TABLE OF album_song_nested_type WITH DEFAULT KEY,
       END OF artist_album_nested_type.
DATA nested_artist TYPE REF TO artist_album_nested_type.
FIELD-SYMBOLS <temp1> TYPE album_song_nested_type.
READ TABLE nested_artist->albums INDEX 2 ASSIGNING <temp1>.`;
    testFix(abap, expected);
  });

  it("basic FILTER", async () => {
    const abap = `
TYPES ty TYPE SORTED TABLE OF i WITH UNIQUE DEFAULT KEY.
DATA basket TYPE ty.
DATA sdf LIKE basket.
sdf = FILTER #( basket WHERE table_line = 2 ).`;
    const expected = `
TYPES ty TYPE SORTED TABLE OF i WITH UNIQUE DEFAULT KEY.
DATA basket TYPE ty.
DATA sdf LIKE basket.
DATA temp1 TYPE ty.
LOOP AT basket INTO DATA(temp2) WHERE table_line = 2.
  INSERT temp2 INTO TABLE temp1.
ENDLOOP.
sdf = temp1.`;
    testFix(abap, expected);
  });

  it("FILTER, class scoped types", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES book_id TYPE i.
    TYPES basket_type TYPE SORTED TABLE OF book_id WITH NON-UNIQUE KEY table_line.
    METHODS run IMPORTING basket TYPE basket_type.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA quantity TYPE i.
    quantity = lines( FILTER #( basket WHERE table_line = 2 ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES book_id TYPE i.
    TYPES basket_type TYPE SORTED TABLE OF book_id WITH NON-UNIQUE KEY table_line.
    METHODS run IMPORTING basket TYPE basket_type.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA quantity TYPE i.
    DATA temp1 TYPE lcl=>basket_type.
    LOOP AT basket INTO DATA(temp2) WHERE table_line = 2.
      INSERT temp2 INTO TABLE temp1.
    ENDLOOP.
    quantity = lines( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("MESSAGE, two parameters, template", async () => {
    const abap = `
MESSAGE i300(abc) WITH 'hello' |world|.`;
    const expected = `
DATA(temp1) = |world|.
MESSAGE i300(abc) WITH 'hello' temp1.`;
    testFix(abap, expected);
  });

  it("MESSAGE, two parameters, var", async () => {
    const abap = `
DATA var TYPE i.
MESSAGE i300(abc) WITH var |world|.`;
    const expected = `
DATA var TYPE i.
DATA(temp1) = |world|.
MESSAGE i300(abc) WITH var temp1.`;
    testFix(abap, expected);
  });

  it("Identical LET names, rename variable", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         field TYPE string,
       END OF ty.
DATA val TYPE ty.
val = VALUE ty( LET current = 2 IN field = |sdf{ current }| ).
val = VALUE ty( LET current = 2 IN field = |sdf{ current }| ).`;
    const expected = `
TYPES: BEGIN OF ty,
         field TYPE string,
       END OF ty.
DATA val TYPE ty.
val = VALUE ty( LET temp2 = 2 IN field = |sdf{ temp2 }| ).
val = VALUE ty( LET current = 2 IN field = |sdf{ current }| ).`;
    testFix(abap, expected);
  });

  it("temp3 variable is used in sub scope, dont reuse the name", async () => {
    const abap = `
DATA temp1 TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA initial TYPE i.
APPEND COND string( LET temp3 = initial IN
  WHEN temp3 = 1 THEN |sdf|
  ELSE |sdf| ) TO temp1.
APPEND COND string( LET current_count = initial IN
  WHEN current_count = 1 THEN |bar|
  ELSE |sdf| ) TO temp1.`;
    const expected = `
DATA temp1 TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA initial TYPE i.
DATA temp2 TYPE string.
DATA temp3 TYPE i.
temp3 = initial.
IF temp3 = 1.
  temp2 = |sdf|.
ELSE.
  temp2 = |sdf|.
ENDIF.
APPEND temp2 TO temp1.
DATA temp4 TYPE string.
DATA current_count TYPE i.
current_count = initial.
IF current_count = 1.
  temp4 = |bar|.
ELSE.
  temp4 = |sdf|.
ENDIF.
APPEND temp4 TO temp1.`;
    testFix(abap, expected, [], 2);
  });

  it("Identical FOR names, rename variable", async () => {
    const abap = `
DATA lt_failed TYPE RANGE OF string.
DATA lt_created TYPE RANGE OF string.
DATA lt_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
lt_failed = VALUE #( FOR val IN lt_tab ( option = 'EQ' sign = 'I' low = val ) ).
lt_created = VALUE #( FOR val IN lt_tab ( option = 'EQ' sign = 'I' low = val ) ).`;
    const expected = `
DATA lt_failed TYPE RANGE OF string.
DATA lt_created TYPE RANGE OF string.
DATA lt_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
lt_failed = VALUE #( FOR temp3 IN lt_tab ( option = 'EQ' sign = 'I' low = temp3 ) ).
lt_created = VALUE #( FOR val IN lt_tab ( option = 'EQ' sign = 'I' low = val ) ).`;
    testFix(abap, expected);
  });

  it("Identical FOR names in REDUCE, rename variable", async () => {
    const abap = `
TYPES: BEGIN OF typ1,
         sum TYPE i,
         min TYPE i,
       END OF typ1.
DATA aggrdat TYPE STANDARD TABLE OF typ1 WITH DEFAULT KEY.
DATA members TYPE STANDARD TABLE OF string.
DATA temp2 LIKE LINE OF aggrdat.
temp2-sum = REDUCE i( INIT s = 0 FOR g IN members NEXT s = 2 ).
temp2-min = REDUCE i( INIT min = 10 FOR g IN members NEXT min = 2 ).`;
    const expected = `
TYPES: BEGIN OF typ1,
         sum TYPE i,
         min TYPE i,
       END OF typ1.
DATA aggrdat TYPE STANDARD TABLE OF typ1 WITH DEFAULT KEY.
DATA members TYPE STANDARD TABLE OF string.
DATA temp2 LIKE LINE OF aggrdat.
temp2-sum = REDUCE i( INIT s = 0 FOR temp3 IN members NEXT s = 2 ).
temp2-min = REDUCE i( INIT min = 10 FOR g IN members NEXT min = 2 ).`;
    testFix(abap, expected);
  });

  it("Identical FOR names in REDUCE INIT, rename variable", async () => {
    const abap = `
DATA members TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA: BEGIN OF aggr,
        sum TYPE i,
        avg TYPE i,
      END OF aggr.
aggr-sum = REDUCE i( INIT s = 0 FOR g1 IN members NEXT s = s + 1 ).
aggr-avg = REDUCE i( INIT s = 0 FOR g2 IN members NEXT s = s + 1 ).`;
    const expected = `
DATA members TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA: BEGIN OF aggr,
        sum TYPE i,
        avg TYPE i,
      END OF aggr.
aggr-sum = REDUCE i( INIT temp2 = 0 FOR g1 IN members NEXT temp2 = temp2 + 1 ).
aggr-avg = REDUCE i( INIT s = 0 FOR g2 IN members NEXT s = s + 1 ).`;
    testFix(abap, expected);
  });

  it("Arithmetics after REDUCE", async () => {
    const abap = `
DATA val TYPE i.
DATA members TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
val = REDUCE i( INIT s = 0 FOR g IN members NEXT s = s + 1 ) / lines( members ).`;
    const expected = `
DATA val TYPE i.
DATA members TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA temp1 TYPE i.
DATA(s) = 0.
LOOP AT members INTO DATA(g).
  s = s + 1.
ENDLOOP.
temp1 = s.
val = temp1 / lines( members ).`;
    testFix(abap, expected);
  });

  it("LOOP with line breaks", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         artist_id TYPE i,
         album_id  TYPE i,
       END OF ty.
DATA songs TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
LOOP AT songs ASSIGNING FIELD-SYMBOL(<wa_song>)
  WHERE artist_id = 2 AND
  album_id = 2.
ENDLOOP.`;
    const expected = `
TYPES: BEGIN OF ty,
         artist_id TYPE i,
         album_id  TYPE i,
       END OF ty.
DATA songs TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
FIELD-SYMBOLS <wa_song> LIKE LINE OF songs.
LOOP AT songs ASSIGNING <wa_song>
  WHERE artist_id = 2 AND
  album_id = 2.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("COND with THROW", async () => {
    const abap = `
DATA(x) = COND i( WHEN 1 = 1 THEN THROW cx_smime( ) ).`;
    const expected = `
DATA temp1 TYPE i.
IF 1 = 1.
  RAISE EXCEPTION NEW cx_smime( ).
ELSE.
  CLEAR temp1.
ENDIF.
DATA(x) = temp1.`;
    testFix(abap, expected);
  });

  describe("SQL, a host variable named like a column", () => {
    const ztab = new MemoryFile("ztab.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>table</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>ID</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>NAME</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000040</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000020</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);

    it("WHERE id = @id, the value goes through a variable of its own", async () => {
      const abap = `
FORM foo.
  DATA id TYPE ztab-id.
  DATA row TYPE ztab.
  SELECT SINGLE * FROM ztab INTO @row WHERE id = @id.
ENDFORM.`;
      const expected = `
FORM foo.
  DATA id TYPE ztab-id.
  DATA row TYPE ztab.
  DATA(temp1) = id.
  SELECT SINGLE * FROM ztab INTO @row WHERE id = @temp1.
ENDFORM.`;
      testFix(abap, expected, [ztab]);
    });

    it("UPDATE SET and WHERE, all the way down", async () => {
      const abap = `
FORM foo USING id TYPE ztab-id name TYPE ztab-name.
  UPDATE ztab SET name = @name WHERE id = @id.
ENDFORM.`;
      const expected = `
FORM foo USING id TYPE ztab-id name TYPE ztab-name.
  DATA temp1 LIKE id.
  temp1 = id.
  DATA temp2 LIKE name.
  temp2 = name.
  UPDATE ztab SET name = temp2 WHERE id = temp1.
ENDFORM.`;
      testFixAll(abap, expected, [ztab]);
    });

    it("a name that is no column, only the @ is removed", async () => {
      const abap = `
FORM foo.
  DATA lv_id TYPE ztab-id.
  DATA row TYPE ztab.
  SELECT SINGLE * FROM ztab INTO @row WHERE id = @lv_id.
ENDFORM.`;
      const expected = `
FORM foo.
  DATA lv_id TYPE ztab-id.
  DATA row TYPE ztab.
  SELECT SINGLE * FROM ztab INTO row WHERE id = lv_id.
ENDFORM.`;
      testFix(abap, expected, [ztab]);
    });

    it("a target named like a column, only the @ is removed", async () => {
      const abap = `
FORM foo.
  DATA id TYPE ztab-id.
  SELECT SINGLE id FROM ztab INTO @id WHERE name = 'A'.
ENDFORM.`;
      const expected = `
FORM foo.
  DATA id TYPE ztab-id.
  SELECT SINGLE id FROM ztab INTO id WHERE name = 'A'.
ENDFORM.`;
      testFix(abap, expected, [ztab]);
    });
  });

  it("SELECT, complex @ value", async () => {
    const abap = `
SELECT SINGLE FROM z2ui5_t_draft
FIELDS *
WHERE uuid = @( client->get_val( ) )
INTO @ls_db.`;
    const expected = `
DATA(temp1) = client->get_val( ).
SELECT SINGLE FROM z2ui5_t_draft
FIELDS *
WHERE uuid = @temp1
INTO @ls_db.`;
    testFix(abap, expected);
  });

  it("SWITCH with THROW in ELSE", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_text TYPE string.
lv_text = SWITCH string( lv_a WHEN \`A\` THEN \`B\` ELSE THROW cx_sy_zerodivide( ) ).`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
CASE lv_a.
  WHEN \`A\`.
    temp1 = \`B\`.
  WHEN OTHERS.
    DATA temp2 TYPE REF TO cx_sy_zerodivide.
    CREATE OBJECT temp2 TYPE cx_sy_zerodivide.
    RAISE EXCEPTION temp2.
ENDCASE.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  it("SWITCH with THROW after THEN, with parameters over several lines", async () => {
    const abap = `
DATA lv_a TYPE string.
DATA lv_text TYPE string.
lv_text = SWITCH string( lv_a
  WHEN \`A\` THEN throw cx_sy_zerodivide(
    operation = lv_a )
  WHEN \`B\` THEN \`C\` ).`;

    const expected = `
DATA lv_a TYPE string.
DATA lv_text TYPE string.
DATA temp1 TYPE string.
CASE lv_a.
  WHEN \`A\`.
    DATA temp2 TYPE REF TO cx_sy_zerodivide.
    CREATE OBJECT temp2 TYPE cx_sy_zerodivide EXPORTING operation = lv_a.
    RAISE EXCEPTION temp2.
  WHEN \`B\`.
    temp1 = \`C\`.
ENDCASE.
lv_text = temp1.`;

    testFixAll(abap, expected);
  });

  it("COND with THROW, lower case", async () => {
    const abap = `
DATA(x) = COND i( WHEN 1 = 1 THEN throw cx_smime( ) ).`;
    const expected = `
DATA temp1 TYPE i.
IF 1 = 1.
  RAISE EXCEPTION NEW cx_smime( ).
ELSE.
  CLEAR temp1.
ENDIF.
DATA(x) = temp1.`;
    testFix(abap, expected);
  });

  it("CORRESPONDING BASE", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
         field2 TYPE i,
       END OF ty.
TYPES: BEGIN OF ty2,
         field2 TYPE i,
       END OF ty2.
DATA ls_item TYPE ty2.
DATA ls_new TYPE ty.
ls_item-field2 = 2.
ls_new = CORRESPONDING #( BASE ( VALUE #( field1 = 1 ) ) ls_item ).`;
    const expected = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
         field2 TYPE i,
       END OF ty.
TYPES: BEGIN OF ty2,
         field2 TYPE i,
       END OF ty2.
DATA ls_item TYPE ty2.
DATA ls_new TYPE ty.
ls_item-field2 = 2.
ls_new = VALUE #( field1 = 1 ).
MOVE-CORRESPONDING ls_item TO ls_new.`;
    testFix(abap, expected);
  });

  it("REF non qualified type name", async () => {
    const abap = `
DATA: BEGIN OF ms_db,
        foo TYPE string,
      END OF ms_db.
GET REFERENCE OF ms_db INTO DATA(val).`;
    const expected = `
DATA: BEGIN OF ms_db,
        foo TYPE string,
      END OF ms_db.
DATA val LIKE REF TO ms_db.
GET REFERENCE OF ms_db INTO val.`;
    testFix(abap, expected);
  });

  it("something after cond", async () => {
    const abap = `
DATA lv_test TYPE string.
lv_test = COND #( WHEN 1 = 1 THEN 'AAA' ELSE 'BBB' ) && 'CCC'.`;
    const expected = `
DATA lv_test TYPE string.
DATA temp1 LIKE lv_test.
IF 1 = 1.
  temp1 = 'AAA'.
ELSE.
  temp1 = 'BBB'.
ENDIF.
lv_test = temp1 && 'CCC'.`;
    testFix(abap, expected);
  });

  it.skip("SELECT AS", async () => {
    const abap = `
  SELECT 'I' AS direction, keyval, alias
    FROM zin
    WHERE mandt = @sy-mandt
    ORDER BY direction, keyval
    INTO TABLE @lt_target.`;
    const expected = `
sdf`;
    testFix(abap, expected);
  });

  it.skip("SELECT UNION", async () => {
    const abap = `
  SELECT 'I' AS direction, keyval, alias
    FROM zin
    WHERE mandt = @sy-mandt
  UNION
  SELECT 'O' AS direction, keyval, alias
    FROM zout
    WHERE mandt = @sy-mandt
  ORDER BY direction, keyval
  INTO TABLE @lt_target.`;
    const expected = `
sdf`;
    testFix(abap, expected);
  });

  it("LOOP over REF TO TABLE", async () => {
    const abap = `
TYPES ty_t_string TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lt_stringtab TYPE STANDARD TABLE OF ty_t_string WITH DEFAULT KEY.
LOOP AT lt_stringtab REFERENCE INTO DATA(lr_row).
ENDLOOP.`;
    const expected = `
TYPES ty_t_string TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lt_stringtab TYPE STANDARD TABLE OF ty_t_string WITH DEFAULT KEY.
DATA temp1 LIKE LINE OF lt_stringtab.
DATA lr_row LIKE REF TO temp1.
LOOP AT lt_stringtab REFERENCE INTO lr_row.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("nesting vs line_exists()", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
IF 1 = 2.
ELSEIF line_exists( tab[ table_line = 'moo' ] ).
ENDIF.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA temp1 LIKE sy-subrc.
READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
temp1 = sy-subrc.
IF 1 = 2.
ELSEIF temp1 = 0.
ENDIF.`;
    testFix(abap, expected);
  });

  it("double nesting vs line_exists()", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
IF 1 = 2.
  WRITE 'foo'.
  IF 1 = 2.
    WRITE 'foo'.
  ELSEIF line_exists( tab[ table_line = 'moo' ] ).
    WRITE 'foo'.
  ENDIF.
ENDIF.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
IF 1 = 2.
  WRITE 'foo'.
  DATA temp1 LIKE sy-subrc.
  READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF 1 = 2.
    WRITE 'foo'.
  ELSEIF temp1 = 0.
    WRITE 'foo'.
  ENDIF.
ENDIF.`;
    testFix(abap, expected);
  });

  it("extra elseif, nesting vs line_exists()", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
IF 1 = 2.
ELSEIF 1 = 2.
ELSEIF line_exists( tab[ table_line = 'moo' ] ).
ENDIF.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA temp1 LIKE sy-subrc.
READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
temp1 = sy-subrc.
IF 1 = 2.
ELSEIF 1 = 2.
ELSEIF temp1 = 0.
ENDIF.`;
    testFix(abap, expected);
  });

  it("line_exists() in IF behind AND, read only behind the guard", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row,
           key TYPE i,
         END OF ty_row.
  DATA lr_tab TYPE REF TO data.
  DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  IF lr_tab IS BOUND AND line_exists( lt_tab[ key = 1 ] ).
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row,
           key TYPE i,
         END OF ty_row.
  DATA lr_tab TYPE REF TO data.
  DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  IF lr_tab IS BOUND.
    READ TABLE lt_tab WITH KEY key = 1 TRANSPORTING NO FIELDS.
    temp1 = sy-subrc.
  ENDIF.
  IF lr_tab IS BOUND AND temp1 = 0.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists() in IF behind AND, the table is the dereferenced guard", async () => {
    const abap = `FORM bar.
  DATA lr_tab TYPE REF TO string_table.
  IF lr_tab IS BOUND AND line_exists( lr_tab->*[ table_line = 'a' ] ).
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lr_tab TYPE REF TO string_table.
  DATA temp1 LIKE sy-subrc.
  IF lr_tab IS BOUND.
    READ TABLE lr_tab->* WITH KEY table_line = 'a' TRANSPORTING NO FIELDS.
    temp1 = sy-subrc.
  ENDIF.
  IF lr_tab IS BOUND AND temp1 = 0.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_index() in IF behind AND, read only behind the guard", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA lv_on TYPE abap_bool.
  IF lv_on = abap_true AND line_index( lt_list[ table_line = 1 ] ) > 1.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA lv_on TYPE abap_bool.
  DATA temp1 LIKE sy-subrc.
  IF lv_on = abap_true.
    READ TABLE lt_list WITH KEY table_line = 1 TRANSPORTING NO FIELDS.
    IF sy-subrc = 0.
      temp1 = sy-tabix.
    ELSE.
      temp1 = 0.
    ENDIF.
  ENDIF.
  IF lv_on = abap_true AND temp1 > 1.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists() in IF behind OR, read only when the left operand is false", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  IF lt_list IS INITIAL OR line_exists( lt_list[ table_line = 1 ] ).
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  IF NOT ( lt_list IS INITIAL ).
    READ TABLE lt_list WITH KEY table_line = 1 TRANSPORTING NO FIELDS.
    temp1 = sy-subrc.
  ENDIF.
  IF lt_list IS INITIAL OR temp1 = 0.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists() in IF behind AND, a sy-subrc read later is kept inside the guard", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA lv_on TYPE abap_bool.
  IF lv_on = abap_true AND line_exists( lt_list[ table_line = 1 ] ).
    WRITE sy-subrc.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA lv_on TYPE abap_bool.
  DATA temp1 LIKE sy-subrc.
  DATA temp2 LIKE sy-subrc.
  IF lv_on = abap_true.
    temp2 = sy-subrc.
    READ TABLE lt_list WITH KEY table_line = 1 TRANSPORTING NO FIELDS.
    temp1 = sy-subrc.
    sy-subrc = temp2.
  ENDIF.
  IF lv_on = abap_true AND temp1 = 0.
    WRITE sy-subrc.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists() in IF behind a functional method call, not repeated in a guard", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS check RETURNING VALUE(rv) TYPE abap_bool.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD check.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  IF lcl=>check( ) = abap_true AND line_exists( lt_list[ table_line = 1 ] ).
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS check RETURNING VALUE(rv) TYPE abap_bool.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD check.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  READ TABLE lt_list WITH KEY table_line = 1 TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF lcl=>check( ) = abap_true AND temp1 = 0.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists() in IF behind a table expression, unconditional as before", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  IF lt_list[ 1 ] = 2 AND line_exists( lt_list[ table_line = 1 ] ).
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  READ TABLE lt_list WITH KEY table_line = 1 TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF lt_list[ 1 ] = 2 AND temp1 = 0.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("line_exists() in ELSEIF, the IF reads sy-subrc", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA prev TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA result TYPE string.
READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
IF sy-subrc <> 0.
  result = 'unknown'.
ELSEIF line_exists( prev[ table_line = 'moo' ] ).
  result = 'continued'.
ENDIF.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA prev TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA result TYPE string.
READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
DATA temp1 LIKE sy-subrc.
DATA temp2 LIKE sy-subrc.
temp2 = sy-subrc.
READ TABLE prev WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
temp1 = sy-subrc.
sy-subrc = temp2.
IF sy-subrc <> 0.
  result = 'unknown'.
ELSEIF temp1 = 0.
  result = 'continued'.
ENDIF.`;
    testFix(abap, expected);
  });

  it("line_exists() in a LOOP whose body reads sy-tabix", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA other TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA row TYPE string.
LOOP AT tab INTO row.
  IF line_exists( other[ table_line = row ] ).
    DELETE tab INDEX sy-tabix.
  ENDIF.
ENDLOOP.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA other TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA row TYPE string.
LOOP AT tab INTO row.
  DATA temp1 LIKE sy-subrc.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE other WITH KEY table_line = row TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  sy-tabix = temp2.
  IF temp1 = 0.
    DELETE tab INDEX sy-tabix.
  ENDIF.
ENDLOOP.`;
    testFix(abap, expected);
  });

  it("line_index(), the procedure reads sy-subrc and sy-tabix", async () => {
    const abap = `
FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA idx TYPE i.
  idx = line_index( tab[ table_line = 'moo' ] ).
  WRITE / sy-subrc.
  WRITE / sy-tabix.
ENDFORM.`;
    const expected = `
FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA idx TYPE i.
  DATA temp1 LIKE sy-subrc.
  DATA temp2 LIKE sy-subrc.
  DATA temp3 LIKE sy-tabix.
  temp2 = sy-subrc.
  temp3 = sy-tabix.
  READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
  IF sy-subrc = 0.
    temp1 = sy-tabix.
  ELSE.
    temp1 = 0.
  ENDIF.
  sy-subrc = temp2.
  sy-tabix = temp3.
  idx = temp1.
  WRITE / sy-subrc.
  WRITE / sy-tabix.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("line_index(), zero when the row is not found", async () => {
    const abap = `
DATA tab TYPE SORTED TABLE OF string WITH UNIQUE KEY table_line.
DATA idx TYPE i.
idx = line_index( tab[ table_line = 'moo' ] ).`;
    const expected = `
DATA tab TYPE SORTED TABLE OF string WITH UNIQUE KEY table_line.
DATA idx TYPE i.
DATA temp1 LIKE sy-subrc.
READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  temp1 = sy-tabix.
ELSE.
  temp1 = 0.
ENDIF.
idx = temp1.`;
    testFix(abap, expected);
  });

  it("line_index() in a larger expression", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA idx TYPE i.
idx = line_index( tab[ table_line = 'moo' ] ) + line_index( tab[ table_line = 'boo' ] ) * 2.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA idx TYPE i.
DATA temp1 LIKE sy-subrc.
READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  temp1 = sy-tabix.
ELSE.
  temp1 = 0.
ENDIF.
DATA temp2 LIKE sy-subrc.
READ TABLE tab WITH KEY table_line = 'boo' TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  temp2 = sy-tabix.
ELSE.
  temp2 = 0.
ENDIF.
idx = temp1 + temp2 * 2.`;
    testFixAll(abap, expected);
  });

  it("line_index() in ELSEIF", async () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
IF 1 = 2.
ELSEIF line_index( tab[ table_line = 'boo' ] ) > 0.
ENDIF.`;
    const expected = `
DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA temp1 LIKE sy-subrc.
READ TABLE tab WITH KEY table_line = 'boo' TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  temp1 = sy-tabix.
ELSE.
  temp1 = 0.
ENDIF.
IF 1 = 2.
ELSEIF temp1 > 0.
ENDIF.`;
    testFix(abap, expected);
  });

  it("line_exists(), sy-subrc read in another procedure only", async () => {
    const abap = `
FORM other.
  WRITE / sy-subrc.
ENDFORM.

FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  IF line_exists( tab[ table_line = 'moo' ] ).
  ENDIF.
ENDFORM.`;
    const expected = `
FORM other.
  WRITE / sy-subrc.
ENDFORM.

FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF temp1 = 0.
  ENDIF.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("line_exists(), sy-subrc read before the statement only", async () => {
    const abap = `
FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  READ TABLE tab WITH KEY table_line = 'foo' TRANSPORTING NO FIELDS.
  WRITE / sy-subrc.
  IF line_exists( tab[ table_line = 'moo' ] ).
  ENDIF.
ENDFORM.`;
    const expected = `
FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  READ TABLE tab WITH KEY table_line = 'foo' TRANSPORTING NO FIELDS.
  WRITE / sy-subrc.
  DATA temp1 LIKE sy-subrc.
  READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF temp1 = 0.
  ENDIF.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("line_exists() in a DO, sy-subrc read at the start of the next pass", async () => {
    const abap = `
FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DO 2 TIMES.
    WRITE / sy-subrc.
    IF line_exists( tab[ table_line = 'moo' ] ).
    ENDIF.
  ENDDO.
ENDFORM.`;
    const expected = `
FORM run.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DO 2 TIMES.
    WRITE / sy-subrc.
    DATA temp1 LIKE sy-subrc.
    DATA temp2 LIKE sy-subrc.
    temp2 = sy-subrc.
    READ TABLE tab WITH KEY table_line = 'moo' TRANSPORTING NO FIELDS.
    temp1 = sy-subrc.
    sy-subrc = temp2.
    IF temp1 = 0.
    ENDIF.
  ENDDO.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("REDUCE with inferred INIT value", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         title TYPE string,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA t_tab TYPE ty_tab.
t_tab = REDUCE #( INIT ret = VALUE #( ) FOR n = 1 WHILE n < 10 NEXT
     ret = VALUE #( BASE ret ( title = 'Hans' ) ) ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         title TYPE string,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA t_tab TYPE ty_tab.
DATA temp1 TYPE ty_tab.
DATA(ret) = VALUE ty_tab( ).
DATA n TYPE i.
n = 1.
DATA temp2 LIKE sy-index.
temp2 = sy-index.
WHILE n < 10.
  sy-index = temp2.
  ret = VALUE #( BASE ret ( title = 'Hans' ) ).
  n = n + 1.
ENDWHILE.
temp1 = ret.
t_tab = temp1.`;
    testFix(abap, expected);
  });

  it("Anonymous table type", async () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         title TYPE string,
       END OF ty_row.
DATA t_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
t_tab = REDUCE #( INIT ret = VALUE #( ) FOR n = 1 WHILE n < 10 NEXT
     ret = VALUE #( BASE ret ( title = 'Hans' ) ) ).`;
    const expected = `
TYPES: BEGIN OF ty_row,
         title TYPE string,
       END OF ty_row.
TYPES temp1 TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA t_tab TYPE temp1.
t_tab = REDUCE #( INIT ret = VALUE #( ) FOR n = 1 WHILE n < 10 NEXT
     ret = VALUE #( BASE ret ( title = 'Hans' ) ) ).`;
    testFix(abap, expected);
  });

  it("lines with common def", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         descr TYPE string,
         title TYPE string,
         value TYPE string,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA i_tab TYPE ty_tab.
i_tab = VALUE #( descr = 'this is a description'
                 ( title = 'title_01' value = 'value_01' )
                 ( title = 'title_04' value = 'value_04' ) ).`;
    const expected = `
TYPES: BEGIN OF ty,
         descr TYPE string,
         title TYPE string,
         value TYPE string,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA i_tab TYPE ty_tab.
DATA temp1 TYPE ty_tab.
CLEAR temp1.
DATA temp2 LIKE LINE OF temp1.
temp2-descr = 'this is a description'.
temp2-title = 'title_01'.
temp2-value = 'value_01'.
INSERT temp2 INTO TABLE temp1.
temp2-title = 'title_04'.
temp2-value = 'value_04'.
INSERT temp2 INTO TABLE temp1.
i_tab = temp1.`;
    testFix(abap, expected);
  });

  it.skip("basic value FOR", async () => {
    const abap = `
TYPES: BEGIN OF stru,
         name  TYPE string,
         value TYPE string,
       END OF stru.
TYPES resty TYPE STANDARD TABLE OF stru WITH DEFAULT KEY.
TYPES ty TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA result TYPE resty.
DATA lt_types TYPE ty.
DATA lv_types TYPE string.
SPLIT lv_types AT ',' INTO TABLE lt_types.
result = VALUE #( FOR row IN lt_types (
  name = row
  value = row ) ).`;
    const expected = `
sdfs`;
    testFix(abap, expected);
  });

  it("SWITCH, infer type STRING", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar IMPORTING text TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA sdf TYPE abap_bool.
    bar( text = SWITCH #( sdf WHEN abap_true THEN |display| ELSE |edit| ) ).
  ENDMETHOD.
  METHOD bar.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar IMPORTING text TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA sdf TYPE abap_bool.
    DATA temp1 TYPE string.
    CASE sdf.
      WHEN abap_true.
        temp1 = |display|.
      WHEN OTHERS.
        temp1 = |edit|.
    ENDCASE.
    bar( text = temp1 ).
  ENDMETHOD.
  METHOD bar.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("COND, infer type STRING", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar IMPORTING text TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA sdf TYPE abap_bool.
    bar( text = COND #( WHEN sdf = 'csv' THEN |plain_text| ELSE |sdf| ) ).
  ENDMETHOD.
  METHOD bar.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar IMPORTING text TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA sdf TYPE abap_bool.
    DATA temp1 TYPE string.
    IF sdf = 'csv'.
      temp1 = |plain_text|.
    ELSE.
      temp1 = |sdf|.
    ENDIF.
    bar( text = temp1 ).
  ENDMETHOD.
  METHOD bar.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("SELECT FIELDS dynamic", async () => {
    const abap = `SELECT FROM (mv_name) FIELDS * INTO CORRESPONDING FIELDS OF TABLE <tab> UP TO 100 ROWS.`;
    const expected = `SELECT * FROM (mv_name)  INTO CORRESPONDING FIELDS OF TABLE <tab> UP TO 100 ROWS.`;
    testFix(abap, expected);
  });

  it("SELECT SINGLE FIELDS *, SINGLE stays in front of the field list", async () => {
    const abap = `FORM bar.
  DATA ls_row TYPE voided.
  DATA lv_name TYPE string.
  SELECT SINGLE FROM zdownport_tab
    FIELDS *
    WHERE name = lv_name
    INTO ls_row.
ENDFORM.`;
    const expected = `FORM bar.
  DATA ls_row TYPE voided.
  DATA lv_name TYPE string.
  SELECT SINGLE * FROM zdownport_tab
    
    WHERE name = lv_name
    INTO ls_row.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("SELECT SINGLE FIELDS *, all fixes give a v702 SELECT SINGLE", async () => {
    const abap = `FORM bar.
  DATA ls_row TYPE voided.
  DATA lv_name TYPE string.
  SELECT SINGLE FROM zdownport_tab
    FIELDS *
    WHERE name = @lv_name
    INTO @ls_row.
ENDFORM.`;
    const expected = `FORM bar.
  DATA ls_row TYPE voided.
  DATA lv_name TYPE string.
  SELECT SINGLE * FROM zdownport_tab INTO ls_row
    
    WHERE name = lv_name.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("SELECT SINGLE FIELDS field list, SINGLE stays in front of the field list", async () => {
    const abap = `FORM bar.
  DATA lv_value TYPE string.
  SELECT SINGLE FROM zdownport_tab FIELDS value WHERE name = 'A' INTO lv_value.
ENDFORM.`;
    const expected = `FORM bar.
  DATA lv_value TYPE string.
  SELECT SINGLE value FROM zdownport_tab  WHERE name = 'A' INTO lv_value.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("SELECT SINGLE FOR UPDATE FIELDS *, field list goes behind FOR UPDATE", async () => {
    const abap = `FORM bar.
  DATA ls_row TYPE voided.
  SELECT SINGLE FOR UPDATE FROM zdownport_tab FIELDS * WHERE name = 'A' INTO ls_row.
ENDFORM.`;
    const expected = `FORM bar.
  DATA ls_row TYPE voided.
  SELECT SINGLE FOR UPDATE * FROM zdownport_tab  WHERE name = 'A' INTO ls_row.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("SELECT FIELDS single named field, FIELDS keyword is not moved along", async () => {
    const abap = `FORM bar.
  DATA lt_names TYPE voided.
  SELECT FROM zdownport_tab FIELDS name WHERE name = 'A' INTO TABLE lt_names.
ENDFORM.`;
    const expected = `FORM bar.
  DATA lt_names TYPE voided.
  SELECT name FROM zdownport_tab  WHERE name = 'A' INTO TABLE lt_names.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("SELECT FIELDS DISTINCT, DISTINCT is kept", async () => {
    const abap = `FORM bar.
  DATA lt_names TYPE voided.
  SELECT FROM zdownport_tab FIELDS DISTINCT name value WHERE name = 'A' INTO TABLE lt_names.
ENDFORM.`;
    const expected = `FORM bar.
  DATA lt_names TYPE voided.
  SELECT DISTINCT name value FROM zdownport_tab  WHERE name = 'A' INTO TABLE lt_names.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("SELECT FIELDS * without SINGLE, field list stays directly behind SELECT", async () => {
    const abap = `FORM bar.
  DATA lt_rows TYPE voided.
  SELECT FROM zdownport_tab FIELDS * WHERE name = 'A' INTO TABLE lt_rows.
ENDFORM.`;
    const expected = `FORM bar.
  DATA lt_rows TYPE voided.
  SELECT * FROM zdownport_tab  WHERE name = 'A' INTO TABLE lt_rows.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("outline, READ TABLE ASSIGNING WITH KEY on next line", async () => {
    const abap = `TYPES: BEGIN OF ty_line,
    foo TYPE i,
  END OF ty_line.
TYPES ty_lines TYPE STANDARD TABLE OF ty_line WITH DEFAULT KEY.
TYPES: BEGIN OF ty_order,
    lines TYPE ty_lines,
  END OF ty_order.
FIELD-SYMBOLS <ls_order> TYPE ty_order.
READ TABLE <ls_order>-lines ASSIGNING FIELD-SYMBOL(<ls_line>)
WITH KEY
foo = 2.`;

    const expected = `TYPES: BEGIN OF ty_line,
    foo TYPE i,
  END OF ty_line.
TYPES ty_lines TYPE STANDARD TABLE OF ty_line WITH DEFAULT KEY.
TYPES: BEGIN OF ty_order,
    lines TYPE ty_lines,
  END OF ty_order.
FIELD-SYMBOLS <ls_order> TYPE ty_order.
FIELD-SYMBOLS <ls_line> TYPE ty_line.
READ TABLE <ls_order>-lines ASSIGNING <ls_line>
WITH KEY
foo = 2.`;

    testFix(abap, expected);
  });

  it("string_table, inferred row", async () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>STRING_TABLE</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>STRG</DATATYPE>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
    <DDTEXT>String Table</DDTEXT>
    <TYPELEN>000008</TYPELEN>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const abap = `DATA itab TYPE string_table.
APPEND CONV #( 'ABC' ) TO itab.`;

    const expected = `DATA itab TYPE string_table.
DATA temp1 LIKE LINE OF itab.
temp1 = 'ABC'.
APPEND temp1 TO itab.`;

    testFix(abap, expected, [new MemoryFile("string_table.ttyp.xml", xml)]);
  });

  it("table expression in ELSEIF, index", async () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
IF 1 = 2.
ELSEIF tab[ 1 ] = 2.
ENDIF.`;

    expect(() => { testFix(abap, ""); }).to.throw("downport, unable to downport table expression in ELSEIF");
  });

  it("table expression in ELSEIF, condition", async () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
IF 1 = 2.
ELSEIF tab[ table_line = 3 ] = 2.
ENDIF.`;

    expect(() => { testFix(abap, ""); }).to.throw("downport, unable to downport table expression in ELSEIF");
  });

  it("standalone NEW", async () => {
    const abap = `CLASS lcl DEFINITION.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  NEW lcl( ).`;

    const expected = `CLASS lcl DEFINITION.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  CREATE OBJECT temp1 TYPE lcl.`;

    testFix(abap, expected);
  });

  it("non-simple READ TABLE table", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    CLASS-METHODS get RETURNING VALUE(rt_tab) TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.

  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  READ TABLE lcl=>get( ) INDEX 1 TRANSPORTING NO FIELDS.`;

    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    CLASS-METHODS get RETURNING VALUE(rt_tab) TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.

  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA(temp1) = lcl=>get( ).
  READ TABLE temp1 INDEX 1 TRANSPORTING NO FIELDS.`;

    testFix(abap, expected);
  });

  it("SELECT, exists", async () => {
    const abap = `SELECT SINGLE @abap_true FROM voided INTO @DATA(lv_exists).`;
    const expected = `DATA lv_exists TYPE abap_bool.
SELECT SINGLE @abap_true FROM voided INTO @lv_exists.`;
    // hmm, this doesnt work in next step
    testFix(abap, expected);
  });

  it("more ALPHA = OUT", async () => {
    const abap = `DATA str TYPE string.
DATA foo TYPE c LENGTH 10.
str = condense( |{ foo ALPHA = OUT }| ) && condense( |{ foo ALPHA = OUT }| ).`;
    const expected = `DATA str TYPE string.
DATA foo TYPE c LENGTH 10.
DATA temp1 TYPE string.
CALL FUNCTION 'CONVERSION_EXIT_ALPHA_OUTPUT'
  EXPORTING
    input  = foo
  IMPORTING
    output = temp1.
str = condense( |{ temp1 }| ) && condense( |{ foo ALPHA = OUT }| ).`;
    // hmm, this doesnt work in next step
    testFix(abap, expected);
  });

  it("more ALPHA = OUT, second template", async () => {
    const abap = `DATA str TYPE string.
DATA foo TYPE c LENGTH 10.
str = |sdfsd| && condense( |{ foo ALPHA = OUT }| ).`;
    const expected = `DATA str TYPE string.
DATA foo TYPE c LENGTH 10.
DATA temp1 TYPE string.
CALL FUNCTION 'CONVERSION_EXIT_ALPHA_OUTPUT'
  EXPORTING
    input  = foo
  IMPORTING
    output = temp1.
str = |sdfsd| && condense( |{ temp1 }| ).`;
    // hmm, this doesnt work in next step
    testFix(abap, expected);
  });

  it("voided table expression with inline", async () => {
    const abap = `DATA tab TYPE voided.
DATA(row) = VALUE #( tab[ field = 2 ] OPTIONAL ).`;
    const expected = `DATA tab TYPE voided.
DATA temp1 LIKE LINE OF tab.
CLEAR temp1.
READ TABLE tab INTO DATA(temp2) WITH KEY field = 2.
IF sy-subrc = 0.
  temp1 = temp2.
ENDIF.
DATA(row) = temp1.`;
    testFix(abap, expected);
  });

  it("CORRESPONDING non simple inferred", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             bar TYPE i,
           END OF ty.
    CLASS-METHODS run IMPORTING blah TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE lcl=>ty.
  lcl=>run( CORRESPONDING #( foo ) ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             bar TYPE i,
           END OF ty.
    CLASS-METHODS run IMPORTING blah TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE lcl=>ty.
  DATA temp1 TYPE lcl=>ty.
  CLEAR temp1.
  MOVE-CORRESPONDING foo TO temp1.
  lcl=>run( temp1 ).`;
    testFix(abap, expected);
  });

  it("CORRESPONDING EXCEPT", async () => {
    const abap = `FORM run.
  TYPES: BEGIN OF ty,
           key   TYPE i,
           value TYPE string,
         END OF ty.
  DATA ls_a TYPE ty.
  DATA ls_b TYPE ty.
  ls_b = CORRESPONDING #( ls_a EXCEPT value ).
ENDFORM.`;
    const expected = `FORM run.
  TYPES: BEGIN OF ty,
           key   TYPE i,
           value TYPE string,
         END OF ty.
  DATA ls_a TYPE ty.
  DATA ls_b TYPE ty.
  DATA temp1 TYPE ty.
  CLEAR temp1.
  MOVE-CORRESPONDING ls_a TO temp1.
  CLEAR temp1-value.
  ls_b = temp1.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("CORRESPONDING EXCEPT, dereference and several components as method parameter", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             key   TYPE i,
             value TYPE string,
             data  TYPE string,
           END OF ty.
    CLASS-METHODS run IMPORTING is_row TYPE ty.
    CLASS-METHODS read IMPORTING ir_row TYPE REF TO ty RETURNING VALUE(rs_row) TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
  METHOD read.
    rs_row = CORRESPONDING #( ir_row->* EXCEPT data ).
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE lcl=>ty.
  lcl=>run( CORRESPONDING #( foo EXCEPT value data ) ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             key   TYPE i,
             value TYPE string,
             data  TYPE string,
           END OF ty.
    CLASS-METHODS run IMPORTING is_row TYPE ty.
    CLASS-METHODS read IMPORTING ir_row TYPE REF TO ty RETURNING VALUE(rs_row) TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
  METHOD read.
    DATA temp1 TYPE lcl=>ty.
    CLEAR temp1.
    MOVE-CORRESPONDING ir_row->* TO temp1.
    CLEAR temp1-data.
    rs_row = temp1.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE lcl=>ty.
  DATA temp2 TYPE lcl=>ty.
  CLEAR temp2.
  MOVE-CORRESPONDING foo TO temp2.
  CLEAR temp2-value.
  CLEAR temp2-data.
  lcl=>run( temp2 ).`;
    testFixAll(abap, expected);
  });

  it("CORRESPONDING EXCEPT *", async () => {
    const abap = `FORM run.
  TYPES: BEGIN OF ty,
           key   TYPE i,
           value TYPE string,
         END OF ty.
  DATA ls_a TYPE ty.
  DATA ls_b TYPE ty.
  ls_b = CORRESPONDING #( ls_a EXCEPT * ).
ENDFORM.`;
    const expected = `FORM run.
  TYPES: BEGIN OF ty,
           key   TYPE i,
           value TYPE string,
         END OF ty.
  DATA ls_a TYPE ty.
  DATA ls_b TYPE ty.
  DATA temp1 TYPE ty.
  CLEAR temp1.
  ls_b = temp1.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("CORRESPONDING EXCEPT, internal table, not downported", async () => {
    const abap = `FORM run.
  TYPES: BEGIN OF ty,
           key   TYPE i,
           value TYPE string,
         END OF ty.
  TYPES ty_t TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
  DATA lt_a TYPE ty_t.
  DATA lt_b TYPE ty_t.
  lt_b = CORRESPONDING #( lt_a EXCEPT value ).
ENDFORM.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("SELECT, existence check, abap value in field list", async () => {
    const abap = `
DATA lv_exists TYPE abap_bool.
SELECT SINGLE @abap_true
  FROM tabl INTO @lv_exists
  WHERE field = 2.`;
    const expected = `
DATA lv_exists TYPE abap_bool.
SELECT SINGLE field
  FROM tabl INTO @DATA(temp1)
  WHERE field = 2.
CLEAR lv_exists.
IF sy-subrc = 0.
  lv_exists = abap_true.
ENDIF.`;
    testFix(abap, expected);
  });

  it("APPEND CORRESPONDING BASE", async () => {
    const abap = `
TYPES: BEGIN OF ty1,
         field TYPE i,
         bar   TYPE i,
       END OF ty1.
DATA lt_res TYPE STANDARD TABLE OF ty1 WITH DEFAULT KEY.
DATA: BEGIN OF ls_split,
        bar TYPE i,
      END OF ls_split.

ls_split-bar = 2.
APPEND CORRESPONDING #( BASE ( VALUE #( field = 1 ) ) ls_split ) TO lt_res.`;
    const expected = `
TYPES: BEGIN OF ty1,
         field TYPE i,
         bar   TYPE i,
       END OF ty1.
DATA lt_res TYPE STANDARD TABLE OF ty1 WITH DEFAULT KEY.
DATA: BEGIN OF ls_split,
        bar TYPE i,
      END OF ls_split.

ls_split-bar = 2.
DATA temp1 TYPE ty1.
CLEAR temp1.
temp1-field = 1.
APPEND CORRESPONDING #( BASE ( temp1 ) ls_split ) TO lt_res.`;
    testFix(abap, expected);
  });

  it("APPEND CORRESPONDING BASE, second step", async () => {
    const abap = `
TYPES: BEGIN OF ty1,
         field TYPE i,
         bar   TYPE i,
       END OF ty1.
DATA lt_res TYPE STANDARD TABLE OF ty1 WITH DEFAULT KEY.
DATA: BEGIN OF ls_split,
        bar TYPE i,
      END OF ls_split.

ls_split-bar = 2.
DATA temp1 LIKE LINE OF lt_res.
temp1 = CORRESPONDING #( BASE ( VALUE #( field = 1 ) ) ls_split ).
APPEND temp1 TO lt_res.`;
    const expected = `
TYPES: BEGIN OF ty1,
         field TYPE i,
         bar   TYPE i,
       END OF ty1.
DATA lt_res TYPE STANDARD TABLE OF ty1 WITH DEFAULT KEY.
DATA: BEGIN OF ls_split,
        bar TYPE i,
      END OF ls_split.

ls_split-bar = 2.
DATA temp1 LIKE LINE OF lt_res.
temp1 = VALUE #( field = 1 ).
MOVE-CORRESPONDING ls_split TO temp1.
APPEND temp1 TO lt_res.`;
    testFix(abap, expected);
  });

  it("dynamic FS", async () => {
    const abap = `
ASSIGN ('DYNAMIC') TO FIELD-SYMBOL(<val>).`;
    const expected = `
FIELD-SYMBOLS <val> TYPE any.
ASSIGN ('DYNAMIC') TO <val>.`;
    testFix(abap, expected);
  });

  it("unique name should also check types", async () => {
    const abap = `
TYPES temp1 TYPE c LENGTH 2.
DATA(sdf) = CONV string( 'asdf' ).`;
    const expected = `
TYPES temp1 TYPE c LENGTH 2.
DATA temp2 TYPE string.
temp2 = 'asdf'.
DATA(sdf) = temp2.`;
    testFix(abap, expected);
  });

  it("unique name should also check types, defined in super", async () => {
    const abap = `
CLASS top DEFINITION.
  PUBLIC SECTION.
    TYPES temp1 TYPE c LENGTH 1.
ENDCLASS.
CLASS top IMPLEMENTATION.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM top.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             title TYPE string,
           END OF ty_row.
    DATA t_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    METHODS moo.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD moo.
    DATA flag TYPE abap_bool.
    flag = xsdbool( 1 = 2 OR 3 = 2 ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS top DEFINITION.
  PUBLIC SECTION.
    TYPES temp1 TYPE c LENGTH 1.
ENDCLASS.
CLASS top IMPLEMENTATION.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM top.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             title TYPE string,
           END OF ty_row.
    TYPES temp1_5d85613a56 TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA t_tab TYPE temp1_5d85613a56.
    METHODS moo.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD moo.
    DATA flag TYPE abap_bool.
    flag = xsdbool( 1 = 2 OR 3 = 2 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("unique name should also check types, temp1 defined in subclass", async () => {
    const abap = `
CLASS top DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             title TYPE string,
           END OF ty_row.
    DATA t_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
ENDCLASS.
CLASS top IMPLEMENTATION.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM top.
  PUBLIC SECTION.
    TYPES temp1 TYPE c LENGTH 1.
    METHODS moo.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD moo.
    DATA flag TYPE abap_bool.
    flag = xsdbool( 1 = 2 OR 3 = 2 ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS top DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_row,
             title TYPE string,
           END OF ty_row.
    TYPES temp1_af2c7b4ca0 TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA t_tab TYPE temp1_af2c7b4ca0.
ENDCLASS.
CLASS top IMPLEMENTATION.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM top.
  PUBLIC SECTION.
    TYPES temp1 TYPE c LENGTH 1.
    METHODS moo.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD moo.
    DATA flag TYPE abap_bool.
    flag = xsdbool( 1 = 2 OR 3 = 2 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CASE TYPE to open-abap version, outlined data is okay", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA foo TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_artefact TYPE REF TO object.
  CASE TYPE OF lo_artefact.
    WHEN TYPE lcl INTO DATA(lo_lcl).
      WRITE lo_lcl->foo.
  ENDCASE.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("CASE TYPE to open-abap version, already outlined", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA foo TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_artefact TYPE REF TO object.
  CASE TYPE OF lo_artefact.
    DATA lo_lcl TYPE REF TO lcl.
    WHEN TYPE lcl INTO lo_lcl.
      WRITE lo_lcl->foo.
  ENDCASE.`;
    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("generic, csequence", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE csequence.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA(sdf) = var.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE csequence.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA sdf TYPE string.
    sdf = var.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("xsdbool, another case", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS is_builtin
      IMPORTING iv_type        TYPE string
      RETURNING VALUE(rv_bool) TYPE abap_bool.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD is_builtin.
    rv_bool = xsdbool(
      iv_type = 'int32' OR
      iv_type = 'uint32' ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS is_builtin
      IMPORTING iv_type        TYPE string
      RETURNING VALUE(rv_bool) TYPE abap_bool.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD is_builtin.
    rv_bool = CONV xsdboolean( boolc( iv_type = 'int32' OR
      iv_type = 'uint32' ) ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CORRESPONDING, inline and typed", async () => {
    const abap = `
TYPES ty_t TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA lt_attri2 TYPE ty_t.
DATA(lt_attri) = CORRESPONDING ty_t( lt_attri2 ).`;
    const expected = `
TYPES ty_t TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA lt_attri2 TYPE ty_t.
DATA temp1 TYPE ty_t.
CLEAR temp1.
MOVE-CORRESPONDING lt_attri2 TO temp1.
DATA(lt_attri) = temp1.`;
    testFix(abap, expected);
  });

  it("inlined SELECT typing", async () => {
    const abap = `
SELECT field1 INTO TABLE @DATA(lt_tab) FROM ztab.
READ TABLE lt_tab INTO DATA(ls_tab) WITH KEY field1 = 'ABC'.`;

    const expected = `
TYPES: BEGIN OF temp1,
        field1 TYPE ztab-field1,
      END OF temp1.
DATA lt_tab TYPE STANDARD TABLE OF temp1 WITH DEFAULT KEY.
SELECT field1 INTO TABLE @lt_tab FROM ztab.
READ TABLE lt_tab INTO DATA(ls_tab) WITH KEY field1 = 'ABC'.`;

    const ztab = new MemoryFile("ztab.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>ZTAB</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL0</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <TABNAME>ZTAB</TABNAME>
     <FIELDNAME>FIELD1</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <POSITION>0001</POSITION>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
    <DD03P>
     <TABNAME>ZTAB</TABNAME>
     <FIELDNAME>FIELD2</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <POSITION>0002</POSITION>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);

    testFix(abap, expected, [ztab]);

  });

  it("inlined SELECT typing, 2nd step", async () => {
    const abap = `
TYPES: BEGIN OF temp1,
        field1 TYPE ztab-field1,
      END OF temp1.
DATA lt_tab TYPE STANDARD TABLE OF temp1 WITH DEFAULT KEY.
SELECT field1 INTO TABLE @lt_tab FROM ztab.
READ TABLE lt_tab INTO DATA(ls_tab) WITH KEY field1 = 'ABC'.`;

    const expected = `
TYPES: BEGIN OF temp1,
        field1 TYPE ztab-field1,
      END OF temp1.
DATA lt_tab TYPE STANDARD TABLE OF temp1 WITH DEFAULT KEY.
SELECT field1 INTO TABLE lt_tab FROM ztab.
DATA ls_tab TYPE temp1.
READ TABLE lt_tab INTO ls_tab WITH KEY field1 = 'ABC'.`;

    const ztab = new MemoryFile("ztab.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>ZTAB</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL0</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <TABNAME>ZTAB</TABNAME>
     <FIELDNAME>FIELD1</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <POSITION>0001</POSITION>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
    <DD03P>
     <TABNAME>ZTAB</TABNAME>
     <FIELDNAME>FIELD2</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <POSITION>0002</POSITION>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);

    testFix(abap, expected, [ztab], 2);
  });

  it("SELECT with IN", async () => {
    const abap = `
CONSTANTS lc TYPE c LENGTH 1 VALUE '1'.
DATA sdf TYPE voided.
SELECT * FROM void INTO TABLE @sdf WHERE field IN (@lc).`;
    const expected = `
CONSTANTS lc TYPE c LENGTH 1 VALUE '1'.
DATA sdf TYPE voided.
SELECT * FROM void INTO TABLE sdf WHERE field IN (lc).`;
    testFix(abap, expected);
  });

  it("constructor parameter name from superclass", async () => {
    const abap = `
CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE i.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE REF TO lcl.
  foo = NEW #( 2 ).`;
    const expected = `
CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE i.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE REF TO lcl.
  CREATE OBJECT foo EXPORTING BAR = 2.`;
    testFix(abap, expected);
  });

  it("ASSIGN COMPONENT", async () => {
    const abap = `
DATA: BEGIN OF struc,
        quantity1 TYPE i,
        quantity2 TYPE i,
      END OF struc.
FIELD-SYMBOLS <lv_quantity> TYPE i.
ASSIGN COMPONENT 'QUANTITY' && '1' OF STRUCTURE struc TO <lv_quantity>.
WRITE <lv_quantity>.`;
    const expected = `
DATA: BEGIN OF struc,
        quantity1 TYPE i,
        quantity2 TYPE i,
      END OF struc.
FIELD-SYMBOLS <lv_quantity> TYPE i.
DATA(temp1) = 'QUANTITY' && '1'.
ASSIGN COMPONENT temp1 OF STRUCTURE struc TO <lv_quantity>.
WRITE <lv_quantity>.`;
    testFix(abap, expected);
  });

  it("Character conversion of structure", async () => {
    const abap = `
TYPES: BEGIN OF cty,
         segnam TYPE c LENGTH 10,
         sdata  TYPE c LENGTH 10,
       END OF cty.

TYPES: BEGIN OF row,
         data TYPE c LENGTH 100,
       END OF row.

DATA temp1 TYPE row.
temp1-data = VALUE cty( segnam = 'BB' sdata = 'aa' ).`;
    const expected = `
TYPES: BEGIN OF cty,
         segnam TYPE c LENGTH 10,
         sdata  TYPE c LENGTH 10,
       END OF cty.

TYPES: BEGIN OF row,
         data TYPE c LENGTH 100,
       END OF row.

DATA temp1 TYPE row.
DATA temp2 TYPE cty.
CLEAR temp2.
temp2-segnam = 'BB'.
temp2-sdata = 'aa'.
temp1-data = temp2.`;
    testFix(abap, expected);
  });

  it("Outline clike", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE clike.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA(sdfsd) = bar.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE clike.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA sdfsd TYPE string.
    sdfsd = bar.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("must respect line break when outlininig", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         text TYPE string,
       END OF ty.
DATA foo TYPE ty.
foo = VALUE #( text = 'lorem' &&
  'ipsum' ).`;
    const expected = `
TYPES: BEGIN OF ty,
         text TYPE string,
       END OF ty.
DATA foo TYPE ty.
CLEAR foo.
foo-text = 'lorem' &&
  'ipsum'.`;
    testFix(abap, expected);
  });

  it("must respect line break when outlininig, another", async () => {
    const abap = `
TYPES: BEGIN OF ty,
         text TYPE string,
       END OF ty.
DATA foo TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
foo = VALUE #( ( text = 'lorem' &&
  'ipsum' ) ).`;
    const expected = `
TYPES: BEGIN OF ty,
         text TYPE string,
       END OF ty.
DATA foo TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA temp1 LIKE foo.
CLEAR temp1.
DATA temp2 LIKE LINE OF temp1.
temp2-text = 'lorem' &&
  'ipsum'.
INSERT temp2 INTO TABLE temp1.
foo = temp1.`;
    testFix(abap, expected);
  });

  it("reference, generic typing, ANY downported to REF TO DATA", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING iv_data TYPE any.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA(sdf) = REF #( iv_data ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING iv_data TYPE any.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA sdf TYPE REF TO data.
GET REFERENCE OF iv_data INTO sdf.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("outline MESSAGE value", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo RETURNING VALUE(text) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    MESSAGE foo( ) TYPE 'E'.
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo RETURNING VALUE(text) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA(temp1) = foo( ).
    MESSAGE temp1 TYPE 'E'.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("SELECT, pragma on its own line", async () => {
    const abap = `
DATA tab TYPE voidedd.
SELECT foo, bar
  FROM voided
  INTO CORRESPONDING FIELDS OF TABLE @tab
  ##SUBRC_OK.`;
    const expected = `
DATA tab TYPE voidedd.
SELECT foo bar
  FROM voided
  INTO CORRESPONDING FIELDS OF TABLE tab
  ##SUBRC_OK.`;
    testFix(abap, expected);
  });

  it("SELECT, outline @DATA, table, AS", async () => {
    const abap = `FORM bar.
  SELECT werks AS bar, werks AS foo FROM t001w INTO TABLE @DATA(lt_t001w).
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF temp1,
          bar TYPE t001w-werks,
          foo TYPE t001w-werks,
        END OF temp1.
  DATA lt_t001w TYPE STANDARD TABLE OF temp1 WITH DEFAULT KEY.
  SELECT werks AS bar, werks AS foo FROM t001w INTO TABLE @lt_t001w.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT, outline @DATA, table, aliased tables", async () => {
    const abap = `FORM bar.
  SELECT FROM wbcrossi AS xref
    LEFT OUTER JOIN tadir AS using ON using~obj_name = xref~master
    LEFT OUTER JOIN tadir AS used ON used~obj_name = xref~include
    FIELDS using~devclass AS from_pkg,
           master AS from_name,
           used~devclass AS to_pkg,
           name AS to_name
    INTO TABLE @DATA(itab).
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF temp1,
          from_pkg TYPE tadir-devclass,
          from_name TYPE tadir-master,
          to_pkg TYPE tadir-devclass,
          to_name TYPE tadir-name,
        END OF temp1.
  DATA itab TYPE STANDARD TABLE OF temp1 WITH DEFAULT KEY.
  SELECT FROM wbcrossi AS xref
    LEFT OUTER JOIN tadir AS using ON using~obj_name = xref~master
    LEFT OUTER JOIN tadir AS used ON used~obj_name = xref~include
    FIELDS using~devclass AS from_pkg,
           master AS from_name,
           used~devclass AS to_pkg,
           name AS to_name
    INTO TABLE @itab.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("ALPHA IN", async () => {
    const abap = `
TYPES ty_char TYPE c LENGTH 24.
DATA iv_aufnr TYPE c LENGTH 12.
DATA temp1 TYPE ty_char.
temp1 = |{ sy-mandt }{ iv_aufnr ALPHA = IN }|.
DATA objname LIKE temp1.
objname = temp1.`;

    const expected = `
TYPES ty_char TYPE c LENGTH 24.
DATA iv_aufnr TYPE c LENGTH 12.
DATA temp1 TYPE ty_char.
DATA temp2 TYPE string.
CALL FUNCTION 'CONVERSION_EXIT_ALPHA_INPUT'
  EXPORTING
    input  = iv_aufnr
  IMPORTING
    output = temp2.
temp1 = |{ sy-mandt }{ temp2 }|.
DATA objname LIKE temp1.
objname = temp1.`;

    testFix(abap, expected);
  });

  it("SELECT GROUP BY with comma", async () => {
    const abap = `
DATA tab TYPE voided.
SELECT devclass, object
  FROM tadir
  INTO CORRESPONDING FIELDS OF TABLE @tab
  WHERE object = 'PROG'
  ORDER BY devclass, object.`;

    const expected = `
DATA tab TYPE voided.
SELECT devclass object
  FROM tadir
  INTO CORRESPONDING FIELDS OF TABLE tab
  WHERE object = 'PROG'
  ORDER BY devclass object.`;

    testFix(abap, expected);
  });

  it("SELECT, another1", async () => {
    const abap = `
FIELD-SYMBOLS <fs_data_100> TYPE voided.
SELECT SINGLE belnr FROM /foo/bar INTO @DATA(ls_duplicate)
  WHERE rejection = 'sdf'.`;

    const expected = `
FIELD-SYMBOLS <fs_data_100> TYPE voided.
DATA ls_duplicate TYPE /foo/bar-belnr.
SELECT SINGLE belnr FROM /foo/bar INTO @ls_duplicate
  WHERE rejection = 'sdf'.`;

    testFix(abap, expected);
  });

  it("SELECT, another2", async () => {
    const abap = `
FIELD-SYMBOLS <fs_data_100> TYPE voided.
SELECT SINGLE belnr FROM /foo/bar INTO @DATA(ls_duplicate)
  WHERE bukrs = @<fs_data_100>-object->_ms_ks_inv-bukrs AND
  rejection = 'sdf'.`;

    const expected = `
FIELD-SYMBOLS <fs_data_100> TYPE voided.
DATA ls_duplicate TYPE /foo/bar-belnr.
SELECT SINGLE belnr FROM /foo/bar INTO @ls_duplicate
  WHERE bukrs = @<fs_data_100>-object->_ms_ks_inv-bukrs AND
  rejection = 'sdf'.`;

    testFix(abap, expected);
  });

  it("any table, generic", async () => {
    const abap = `
  FIELD-SYMBOLS <itab> TYPE ANY TABLE.
  LOOP AT <itab> ASSIGNING FIELD-SYMBOL(<row>).
    RETURN.
  ENDLOOP.`;

    const expected = `
  FIELD-SYMBOLS <itab> TYPE ANY TABLE.
  FIELD-SYMBOLS <row> TYPE ANY.
  LOOP AT <itab> ASSIGNING <row>.
    RETURN.
  ENDLOOP.`;

    testFix(abap, expected);
  });

  it("SELECT, basic remove comma and @, move INTO", async () => {
    const abap = `FORM bar.
  DATA: BEGIN OF ls_t100,
          arbgb TYPE t100-arbgb,
          msgnr TYPE t100-msgnr,
        END OF ls_t100.
  SELECT SINGLE arbgb, msgnr FROM t100 WHERE arbgb = '123' INTO @ls_t100.
ENDFORM.`;

    const expected = `FORM bar.
  DATA: BEGIN OF ls_t100,
          arbgb TYPE t100-arbgb,
          msgnr TYPE t100-msgnr,
        END OF ls_t100.
  SELECT SINGLE arbgb, msgnr FROM t100 INTO @ls_t100 WHERE arbgb = '123'.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT, WHERE then INTO then UP TO, move UP TO along with INTO", async () => {
    const abap = `FORM bar USING iv_text TYPE string.
  TYPES: BEGIN OF ty_row,
           req_id TYPE c LENGTH 10,
           name   TYPE c LENGTH 10,
         END OF ty_row.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  SELECT req_id, name FROM voiddbtab
    WHERE name = @iv_text
    INTO TABLE @lt_rows
    UP TO 10 ROWS.
ENDFORM.`;

    const expected = `FORM bar USING iv_text TYPE string.
  TYPES: BEGIN OF ty_row,
           req_id TYPE c LENGTH 10,
           name   TYPE c LENGTH 10,
         END OF ty_row.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  SELECT req_id, name FROM voiddbtab UP TO 10 ROWS INTO TABLE @lt_rows
    WHERE name = @iv_text.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT, a comment in front of the moved INTO stays, and so does the row", async () => {
    const abap = `FORM bar USING iv_text TYPE string.
  DATA lt_rows TYPE STANDARD TABLE OF voiddbtab WITH DEFAULT KEY.
  SELECT * FROM voiddbtab
    WHERE name = @iv_text " comment
    INTO TABLE @lt_rows.
ENDFORM.`;

    const expected = `FORM bar USING iv_text TYPE string.
  DATA lt_rows TYPE STANDARD TABLE OF voiddbtab WITH DEFAULT KEY.
  SELECT * FROM voiddbtab INTO TABLE @lt_rows
    WHERE name = @iv_text " comment
    .
ENDFORM.`;

    testFix(abap, expected);
  });

  it("SELECT, WHERE then INTO then UP TO, fix all", async () => {
    const abap = `FORM bar USING iv_text TYPE string.
  DATA lt_rows TYPE STANDARD TABLE OF voiddbtab WITH DEFAULT KEY.
  SELECT req_id, name FROM voiddbtab WHERE name = @iv_text INTO TABLE @lt_rows UP TO 10 ROWS.
ENDFORM.`;

    const expected = `FORM bar USING iv_text TYPE string.
  DATA lt_rows TYPE STANDARD TABLE OF voiddbtab WITH DEFAULT KEY.
  SELECT req_id name FROM voiddbtab UP TO 10 ROWS INTO TABLE lt_rows WHERE name = iv_text.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("SELECT, ORDER BY then INTO then UP TO, no WHERE", async () => {
    const abap = `FORM bar.
  DATA lt_rows TYPE STANDARD TABLE OF voiddbtab WITH DEFAULT KEY.
  SELECT * FROM voiddbtab ORDER BY PRIMARY KEY INTO TABLE @lt_rows UP TO 5 ROWS.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_rows TYPE STANDARD TABLE OF voiddbtab WITH DEFAULT KEY.
  SELECT * FROM voiddbtab UP TO 5 ROWS INTO TABLE lt_rows ORDER BY PRIMARY KEY.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("SELECT, dynamic, ORDER BY then INTO then BYPASSING BUFFER", async () => {
    const abap = `FORM bar USING iv_tab TYPE string.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  SELECT *
    FROM (iv_tab)
    ORDER BY PRIMARY KEY
    INTO CORRESPONDING FIELDS OF TABLE @<tab>
    BYPASSING BUFFER.
ENDFORM.`;

    const expected = `FORM bar USING iv_tab TYPE string.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  SELECT *
    FROM (iv_tab) BYPASSING BUFFER INTO CORRESPONDING FIELDS OF TABLE <tab>
    ORDER BY PRIMARY KEY.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("SELECT, GROUP BY with commas then INTO", async () => {
    const abap = `FORM bar USING iv_tab TYPE string.
  TYPES: BEGIN OF ty_s_count,
           arbgb TYPE c LENGTH 20,
           msgnr TYPE c LENGTH 3,
           cnt   TYPE i,
         END OF ty_s_count.
  DATA lt_count TYPE STANDARD TABLE OF ty_s_count WITH DEFAULT KEY.
  SELECT arbgb, msgnr, COUNT( * ) AS cnt
    FROM (iv_tab)
    GROUP BY arbgb, msgnr
    ORDER BY arbgb, msgnr
    INTO CORRESPONDING FIELDS OF TABLE @lt_count.
ENDFORM.`;

    const expected = `FORM bar USING iv_tab TYPE string.
  TYPES: BEGIN OF ty_s_count,
           arbgb TYPE c LENGTH 20,
           msgnr TYPE c LENGTH 3,
           cnt   TYPE i,
         END OF ty_s_count.
  DATA lt_count TYPE STANDARD TABLE OF ty_s_count WITH DEFAULT KEY.
  SELECT arbgb msgnr COUNT( * ) AS cnt
    FROM (iv_tab) INTO CORRESPONDING FIELDS OF TABLE lt_count
    GROUP BY arbgb msgnr
    ORDER BY arbgb msgnr.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("SELECT, dynamic WHERE then INTO CORRESPONDING then UP TO", async () => {
    const abap = `FORM bar USING iv_tab TYPE string iv_where TYPE string.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  SELECT * FROM (iv_tab) WHERE (iv_where) INTO CORRESPONDING FIELDS OF TABLE @<tab> UP TO 100 ROWS.
ENDFORM.`;

    const expected = `FORM bar USING iv_tab TYPE string iv_where TYPE string.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  SELECT * FROM (iv_tab) UP TO 100 ROWS INTO CORRESPONDING FIELDS OF TABLE <tab> WHERE (iv_where).
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("SELECT DISTINCT, join, WHERE then INTO then UP TO", async () => {
    const abap = `FORM bar USING iv_name TYPE string.
  TYPES: BEGIN OF ty_row,
           fieldname TYPE c LENGTH 30,
           rollname  TYPE c LENGTH 30,
         END OF ty_row.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  SELECT DISTINCT a~fieldname, b~rollname FROM voida AS a INNER JOIN voidb AS b ON a~tabname = b~tabname WHERE a~tabname = @iv_name INTO TABLE @lt_rows UP TO 500 ROWS.
ENDFORM.`;

    const expected = `FORM bar USING iv_name TYPE string.
  TYPES: BEGIN OF ty_row,
           fieldname TYPE c LENGTH 30,
           rollname  TYPE c LENGTH 30,
         END OF ty_row.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  SELECT DISTINCT a~fieldname b~rollname FROM voida AS a INNER JOIN voidb AS b ON a~tabname = b~tabname UP TO 500 ROWS INTO TABLE lt_rows WHERE a~tabname = iv_name.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("SELECT loop, WHERE NOT then INTO structure then UP TO", async () => {
    const abap = `FORM bar USING iv_text TYPE string.
  DATA ls_row TYPE voiddbtab.
  SELECT * FROM voiddbtab WHERE NOT name = @iv_text INTO @ls_row UP TO 1 ROWS.
  ENDSELECT.
ENDFORM.`;

    const expected = `FORM bar USING iv_text TYPE string.
  DATA ls_row TYPE voiddbtab.
  SELECT * FROM voiddbtab UP TO 1 ROWS INTO ls_row WHERE NOT name = iv_text.
  ENDSELECT.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("SELECT, WHERE then INTO then UP TO then ORDER BY", async () => {
    const abap = `FORM bar USING iv_text TYPE string.
  DATA lt_rows TYPE STANDARD TABLE OF voiddbtab WITH DEFAULT KEY.
  SELECT * FROM voiddbtab WHERE name = @iv_text INTO TABLE @lt_rows UP TO 10 ROWS ORDER BY name.
ENDFORM.`;

    const expected = `FORM bar USING iv_text TYPE string.
  DATA lt_rows TYPE STANDARD TABLE OF voiddbtab WITH DEFAULT KEY.
  SELECT * FROM voiddbtab UP TO 10 ROWS INTO TABLE lt_rows WHERE name = iv_text ORDER BY name.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("SELECT, ORDER BY then INTO then UP TO, UP TO moves along with INTO", async () => {
    const abap = `FORM bar USING iv_tab TYPE string iv_where TYPE string.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  SELECT * FROM (iv_tab) WHERE (iv_where) ORDER BY PRIMARY KEY INTO CORRESPONDING FIELDS OF TABLE @<tab> UP TO 100 ROWS.
ENDFORM.`;

    const expected = `FORM bar USING iv_tab TYPE string iv_where TYPE string.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  SELECT * FROM (iv_tab) UP TO 100 ROWS INTO CORRESPONDING FIELDS OF TABLE <tab> WHERE (iv_where) ORDER BY PRIMARY KEY.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("Dont outline on open-abap", async () => {
    const abap = `DATA(sdf) = 2.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("Dont outline on open-abap", async () => {
    const abap = `DATA(sdf) = abap_true.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("Dont outline on open-abap", async () => {
    const abap = `FORM foo.
DATA max_val TYPE REF TO i.
ASSIGN max_val->* TO FIELD-SYMBOL(<max>).
ENDFORM.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("Dont parameter DATA on open-abap", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar EXPORTING source_type TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    bar( IMPORTING source_type = DATA(source_type) ).
  ENDMETHOD.

  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("line_exists() ok on open abap", async () => {
    const abap = `DATA(has_method_get_subschema) = xsdbool( line_exists( result[ cpdkey = VALUE #( clsname = name_of_callback_class cpdname = 'GET_SUBSCHEMA' ) ] ) ).`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("downport, NEW # default name", async () => {
    const abap = `FORM bar.
  DATA foo TYPE REF TO zcl_global.
  foo = NEW #( 2 ).
ENDFORM.`;
    const gclass = `
CLASS zcl_global DEFINITION PUBLIC.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE i.
ENDCLASS.

CLASS zcl_global IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.`;
    const zglobal = new MemoryFile("zcl_global.clas.abap", gclass);
    const zmain = new MemoryFile("zmain.prog.abap", abap);

    const reg = new Registry(buildConfig(Version.v702));
    reg.addFile(zmain);
    reg.addFile(zglobal);
    reg.parse();
    const issues = new Downport().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1, "single issue expected");
    expect(issues[0].getDefaultFix()).to.not.equal(undefined);
  });

  it("SELECT, remove @ with voided types", async () => {
    const abap = `DATA tab TYPE voided.
DATA result TYPE voided.
SELECT FROM sdfsdfsdf
  FIELDS *
  WHERE uname IN @tab
  INTO CORRESPONDING FIELDS OF TABLE @result.`;
    const expected = `DATA tab TYPE voided.
DATA result TYPE voided.
SELECT * FROM sdfsdfsdf INTO CORRESPONDING FIELDS OF TABLE result
  
  WHERE uname IN tab.`;
    testFixAll(abap, expected);
  });

  it("table expression key, hoist 702 built-in out of the generated WITH KEY operand", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  IF line_exists( lt_list[ table_line = to_upper( lv_name ) ] ).
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  DATA temp1 TYPE string.
  temp1 = to_upper( lv_name ).
  DATA temp2 LIKE sy-subrc.
  READ TABLE lt_list WITH KEY table_line = temp1 TRANSPORTING NO FIELDS.
  temp2 = sy-subrc.
  IF temp2 = 0.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("table expression key, hoist 702 built-in, plain table expression", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  DATA lv_row TYPE string.
  lv_row = lt_list[ table_line = to_upper( lv_name ) ].
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  DATA lv_row TYPE string.
  DATA temp1 TYPE string.
  temp1 = to_upper( lv_name ).
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_list.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_list WITH KEY table_line = temp1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  lv_row = <temp1>.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("READ TABLE WITH KEY, outline a 702 built-in in the key operand", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  READ TABLE lt_list WITH KEY table_line = to_upper( lv_name ) TRANSPORTING NO FIELDS.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  DATA temp1 TYPE string.
  temp1 = to_upper( lv_name ).
  READ TABLE lt_list WITH KEY table_line = temp1 TRANSPORTING NO FIELDS.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("READ TABLE WITH TABLE KEY INTO DATA( ), nested built-ins and CONV in the key operand", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name  TYPE string,
           value TYPE string,
         END OF ty_row.
  DATA lt_rows TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY name.
  DATA lv_name TYPE c LENGTH 30.
  READ TABLE lt_rows INTO DATA(ls_row) WITH TABLE KEY name = to_upper( condense( CONV string( lv_name ) ) ).
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name  TYPE string,
           value TYPE string,
         END OF ty_row.
  DATA lt_rows TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY name.
  DATA lv_name TYPE c LENGTH 30.
  DATA temp1 TYPE string.
  DATA temp2 TYPE string.
  temp2 = lv_name.
  temp1 = to_upper( condense( temp2 ) ).
  DATA ls_row TYPE ty_row.
  READ TABLE lt_rows INTO ls_row WITH TABLE KEY name = temp1.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("READ TABLE WITH KEY, the second key operand", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name  TYPE string,
           value TYPE string,
         END OF ty_row.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  READ TABLE lt_rows WITH KEY name = lv_name value = to_lower( lv_name ) TRANSPORTING NO FIELDS.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name  TYPE string,
           value TYPE string,
         END OF ty_row.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  DATA temp1 TYPE string.
  temp1 = to_lower( lv_name ).
  READ TABLE lt_rows WITH KEY name = lv_name value = temp1 TRANSPORTING NO FIELDS.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("READ TABLE WITH KEY, an older built-in and a field stay", async () => {
    const issues = await findIssues(`FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  READ TABLE lt_list WITH KEY table_line = strlen( lv_name ) TRANSPORTING NO FIELDS.
  READ TABLE lt_list WITH KEY table_line = 1 TRANSPORTING NO FIELDS.
ENDFORM.`);
    expect(issues.length).to.equal(0);
  });

  it("READ TABLE WITH TABLE KEY, a built-in in the key operand stays for open-abap", async () => {
    const issues = await findIssues(`FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE string,
         END OF ty_row.
  DATA lt_rows TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY name.
  DATA ls_row TYPE ty_row.
  DATA lv_name TYPE string.
  READ TABLE lt_rows INTO ls_row WITH TABLE KEY name = to_upper( lv_name ).
ENDFORM.`, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("chained call with CHANGING, outline the object", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ro) TYPE REF TO lcl.
    METHODS chg CHANGING cv TYPE string.
    METHODS imp EXPORTING ev TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD run.
    DATA lv TYPE string.
    lcl=>get( )->chg( CHANGING cv = lv ).
  ENDMETHOD.
ENDCLASS.`;

    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ro) TYPE REF TO lcl.
    METHODS chg CHANGING cv TYPE string.
    METHODS imp EXPORTING ev TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD run.
    DATA lv TYPE string.
    DATA temp1 TYPE REF TO lcl.
    temp1 = lcl=>get( ).
    temp1->chg( CHANGING cv = lv ).
  ENDMETHOD.
ENDCLASS.`;

    testFix(abap, expected);
  });

  it("chained call with IMPORTING on a method of the own class", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ro) TYPE REF TO lcl.
    METHODS chg CHANGING cv TYPE string.
    METHODS imp EXPORTING ev TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD run.
    DATA lv TYPE string.
    get( )->imp( IMPORTING ev = lv ).
  ENDMETHOD.
ENDCLASS.`;

    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ro) TYPE REF TO lcl.
    METHODS chg CHANGING cv TYPE string.
    METHODS imp EXPORTING ev TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD run.
    DATA lv TYPE string.
    DATA temp1 TYPE REF TO lcl.
    temp1 = get( ).
    temp1->imp( IMPORTING ev = lv ).
  ENDMETHOD.
ENDCLASS.`;

    testFix(abap, expected);
  });

  it("chained call with CHANGING, object typed via an interface", async () => {
    const abap = `INTERFACE lif.
  METHODS chg CHANGING cv TYPE string.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ri) TYPE REF TO lif.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA lv TYPE string.
  lcl=>get( )->chg( CHANGING cv = lv ).
ENDFORM.`;

    const expected = `INTERFACE lif.
  METHODS chg CHANGING cv TYPE string.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ri) TYPE REF TO lif.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA lv TYPE string.
  DATA temp1 TYPE REF TO lif.
  temp1 = lcl=>get( ).
  temp1->chg( CHANGING cv = lv ).
ENDFORM.`;

    testFix(abap, expected);
  });

  it("chained call without parameter keywords stays", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ro) TYPE REF TO lcl.
    METHODS chg CHANGING cv TYPE string.
    METHODS imp EXPORTING ev TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD run.
    lcl=>get( )->run( ).
  ENDMETHOD.
ENDCLASS.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("unchained call with CHANGING stays", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ro) TYPE REF TO lcl.
    METHODS chg CHANGING cv TYPE string.
    METHODS imp EXPORTING ev TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD run.
    DATA lv TYPE string.
    DATA lo TYPE REF TO lcl.
    lo->chg( CHANGING cv = lv ).
  ENDMETHOD.
ENDCLASS.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("chained call with CHANGING on open-abap stays", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ro) TYPE REF TO lcl.
    METHODS chg CHANGING cv TYPE string.
    METHODS imp EXPORTING ev TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD run.
    DATA lv TYPE string.
    lcl=>get( )->chg( CHANGING cv = lv ).
  ENDMETHOD.
ENDCLASS.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("INSERT, outline 702 built-in operand", async () => {
    const abap = `FORM bar.
  DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_val TYPE string.
  INSERT substring( val = lv_val off = 1 len = 2 ) INTO TABLE result.
ENDFORM.`;

    const expected = `FORM bar.
  DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_val TYPE string.
  DATA temp1 TYPE string.
  temp1 = substring( val = lv_val off = 1 len = 2 ).
  INSERT temp1 INTO TABLE result.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("INSERT, multi-line 702 built-in operand", async () => {
    const abap = `FORM bar.
  DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_val TYPE string.
  INSERT to_upper(
    lv_val ) INTO TABLE result.
ENDFORM.`;

    const expected = `FORM bar.
  DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_val TYPE string.
  DATA temp1 TYPE string.
  temp1 = to_upper( lv_val ).
  INSERT temp1 INTO TABLE result.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("INSERT, built-in older than 702 stays", async () => {
    const abap = `FORM bar.
  DATA result TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  INSERT lines( result ) INTO TABLE result.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("INSERT, built-in as part of a longer operand is the existing outline", async () => {
    const abap = `FORM bar.
  DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_val TYPE string.
  INSERT lv_val && to_upper( lv_val ) INTO TABLE result.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Outline INSERT source expression");
  });

  it("INSERT, 702 built-in on open-abap stays", async () => {
    const abap = `FORM bar.
  DATA result TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_val TYPE string.
  INSERT to_upper( lv_val ) INTO TABLE result.
ENDFORM.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("CASE, outline 702 built-in operand", async () => {
    const abap = `FORM bar.
  DATA val TYPE string.
  CASE to_upper( val ).
    WHEN \`X\` OR \`TRUE\`.
      WRITE / 'yes'.
  ENDCASE.
ENDFORM.`;

    const expected = `FORM bar.
  DATA val TYPE string.
  DATA temp1 TYPE string.
  temp1 = to_upper( val ).
  CASE temp1.
    WHEN \`X\` OR \`TRUE\`.
      WRITE / 'yes'.
  ENDCASE.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("CASE, outline 702 built-in operand, nested call and integer result", async () => {
    const abap = `FORM bar.
  DATA val TYPE string.
  CASE to_upper( condense( val ) ).
    WHEN \`X\`.
      CASE find( val = val sub = \`A\` ).
        WHEN 2.
          WRITE / 'yes'.
      ENDCASE.
  ENDCASE.
ENDFORM.`;

    const expected = `FORM bar.
  DATA val TYPE string.
  DATA temp1 TYPE string.
  temp1 = to_upper( condense( val ) ).
  CASE temp1.
    WHEN \`X\`.
      DATA temp2 TYPE i.
      temp2 = find( val = val sub = \`A\` ).
      CASE temp2.
        WHEN 2.
          WRITE / 'yes'.
      ENDCASE.
  ENDCASE.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("CASE, built-in with an unnamed argument stays, 702 takes it", async () => {
    const abap = `FORM bar.
  DATA val TYPE string.
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  CASE strlen( val ).
    WHEN 2.
      WRITE / 'two'.
  ENDCASE.
  CASE lines( tab ).
    WHEN 2.
      WRITE / 'two'.
  ENDCASE.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("CASE, functional method call stays, 702 takes it", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get IMPORTING val TYPE string RETURNING VALUE(ret) TYPE string.
    CLASS-METHODS to_upper IMPORTING val TYPE string RETURNING VALUE(ret) TYPE string.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD to_upper.
  ENDMETHOD.
  METHOD run.
    CASE lcl=>get( \`a\` ).
      WHEN \`X\`.
        WRITE / 'yes'.
    ENDCASE.
    CASE to_upper( val = \`a\` ).
      WHEN \`X\`.
        WRITE / 'yes'.
    ENDCASE.
  ENDMETHOD.
ENDCLASS.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("CASE, built-in in WHEN operand and in the body of the branch stays", async () => {
    const abap = `FORM bar.
  DATA val TYPE string.
  DATA res TYPE string.
  CASE val.
    WHEN to_upper( val ).
      res = to_lower( val ).
  ENDCASE.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("CASE, built-in typed by its arguments stays", async () => {
    const abap = `FORM bar.
  DATA val TYPE p LENGTH 10 DECIMALS 2.
  CASE nmax( val1 = val val2 = 1 ).
    WHEN 2.
      WRITE / 'two'.
  ENDCASE.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("CASE, 702 built-in on open-abap stays", async () => {
    const abap = `FORM bar.
  DATA val TYPE string.
  CASE to_upper( val ).
    WHEN \`X\`.
      WRITE / 'yes'.
  ENDCASE.
ENDFORM.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("MOVE-CORRESPONDING, tables", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
           field2 TYPE string,
         END OF ty_a.
  TYPES: BEGIN OF ty_b,
           field1 TYPE i,
         END OF ty_b.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE STANDARD TABLE OF ty_b WITH DEFAULT KEY.
  MOVE-CORRESPONDING lt_a TO lt_b.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
           field2 TYPE string,
         END OF ty_a.
  TYPES: BEGIN OF ty_b,
           field1 TYPE i,
         END OF ty_b.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE STANDARD TABLE OF ty_b WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_a.
  FIELD-SYMBOLS <temp2> LIKE LINE OF lt_b.
  CLEAR lt_b.
  LOOP AT lt_a ASSIGNING <temp1>.
    APPEND INITIAL LINE TO lt_b ASSIGNING <temp2>.
    MOVE-CORRESPONDING <temp1> TO <temp2>.
  ENDLOOP.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("MOVE-CORRESPONDING, generic table field symbols", async () => {
    const abap = `FORM bar.
  FIELD-SYMBOLS <lt_a> TYPE STANDARD TABLE.
  FIELD-SYMBOLS <lt_b> TYPE STANDARD TABLE.
  MOVE-CORRESPONDING <lt_a> TO <lt_b>.
ENDFORM.`;

    const expected = `FORM bar.
  FIELD-SYMBOLS <lt_a> TYPE STANDARD TABLE.
  FIELD-SYMBOLS <lt_b> TYPE STANDARD TABLE.
  FIELD-SYMBOLS <temp1> TYPE any.
  FIELD-SYMBOLS <temp2> TYPE any.
  CLEAR <lt_b>.
  LOOP AT <lt_a> ASSIGNING <temp1>.
    INSERT INITIAL LINE INTO TABLE <lt_b> ASSIGNING <temp2>.
    MOVE-CORRESPONDING <temp1> TO <temp2>.
  ENDLOOP.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("MOVE-CORRESPONDING, tables, KEEPING TARGET LINES", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
         END OF ty_a.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  MOVE-CORRESPONDING lt_a TO lt_b KEEPING TARGET LINES.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
         END OF ty_a.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_a.
  FIELD-SYMBOLS <temp2> LIKE LINE OF lt_b.
  LOOP AT lt_a ASSIGNING <temp1>.
    APPEND INITIAL LINE TO lt_b ASSIGNING <temp2>.
    MOVE-CORRESPONDING <temp1> TO <temp2>.
  ENDLOOP.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("MOVE-CORRESPONDING, CORRESPONDING # over tables ends as the row loop", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
           field2 TYPE string,
         END OF ty_a.
  TYPES: BEGIN OF ty_b,
           field1 TYPE i,
         END OF ty_b.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE STANDARD TABLE OF ty_b WITH DEFAULT KEY.
  lt_b = CORRESPONDING #( lt_a ).
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
           field2 TYPE string,
         END OF ty_a.
  TYPES: BEGIN OF ty_b,
           field1 TYPE i,
         END OF ty_b.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE STANDARD TABLE OF ty_b WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_a.
  FIELD-SYMBOLS <temp2> LIKE LINE OF lt_b.
  CLEAR lt_b.
  LOOP AT lt_a ASSIGNING <temp1>.
    APPEND INITIAL LINE TO lt_b ASSIGNING <temp2>.
    MOVE-CORRESPONDING <temp1> TO <temp2>.
  ENDLOOP.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("MOVE-CORRESPONDING, structures stay", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
         END OF ty_a.
  DATA ls_a TYPE ty_a.
  DATA ls_b TYPE ty_a.
  MOVE-CORRESPONDING ls_a TO ls_b.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("MOVE-CORRESPONDING, sorted target table is not lowered", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
         END OF ty_a.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE SORTED TABLE OF ty_a WITH UNIQUE KEY field1.
  MOVE-CORRESPONDING lt_a TO lt_b.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("MOVE-CORRESPONDING, tables, EXPANDING NESTED TABLES is not lowered", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
         END OF ty_a.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  MOVE-CORRESPONDING lt_a TO lt_b EXPANDING NESTED TABLES.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.some(i => i.getMessage() === "Downport MOVE-CORRESPONDING with tables")).to.equal(false);
  });

  it("MOVE-CORRESPONDING, tables on open-abap stay", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_a,
           field1 TYPE i,
         END OF ty_a.
  DATA lt_a TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  DATA lt_b TYPE STANDARD TABLE OF ty_a WITH DEFAULT KEY.
  MOVE-CORRESPONDING lt_a TO lt_b.
ENDFORM.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("table expression key, built-in older than 702 stays in the operand", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  IF line_exists( lt_list[ table_line = lines( lt_list ) ] ).
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA temp1 LIKE sy-subrc.
  READ TABLE lt_list WITH KEY table_line = lines( lt_list ) TRANSPORTING NO FIELDS.
  temp1 = sy-subrc.
  IF temp1 = 0.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("table expression key, functional method call stays in the operand", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS name RETURNING VALUE(rv_name) TYPE string.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD name.
  ENDMETHOD.
  METHOD run.
    DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    IF line_exists( lt_list[ table_line = me->name( ) ] ).
      WRITE / 'hello'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;

    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS name RETURNING VALUE(rv_name) TYPE string.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD name.
  ENDMETHOD.
  METHOD run.
    DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    DATA temp1 LIKE sy-subrc.
    READ TABLE lt_list WITH KEY table_line = me->name( ) TRANSPORTING NO FIELDS.
    temp1 = sy-subrc.
    IF temp1 = 0.
      WRITE / 'hello'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;

    testFixAll(abap, expected);
  });

  it("table expression key, built-in in the INDEX operand is not a key operand", async () => {
    const abap = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_row TYPE string.
  lv_row = lt_list[ lines( lt_list ) ].
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_row TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_list.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_list INDEX lines( lt_list ) ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  lv_row = <temp1>.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("table expression key, no downport at v740sp02", async () => {
    const issues = await findIssues(`FORM bar.
  DATA lt_list TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_name TYPE string.
  IF line_exists( lt_list[ table_line = to_upper( lv_name ) ] ).
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`, Version.v740sp02);
    expect(issues.length).to.equal(0);
  });

  it("table expression, outlined with ASSIGNING so a component keeps the row address", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row, name TYPE string, END OF ty_row.
  DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DATA lr_ref TYPE REF TO data.
  lr_ref = REF #( lt_tab[ 1 ]-name ).
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row, name TYPE string, END OF ty_row.
  DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DATA lr_ref TYPE REF TO data.
  FIELD-SYMBOLS <temp1> TYPE ty_row-name.
  FIELD-SYMBOLS <temp2> LIKE LINE OF lt_tab.
  DATA temp3 LIKE sy-tabix.
  temp3 = sy-tabix.
  READ TABLE lt_tab INDEX 1 ASSIGNING <temp2>.
  sy-tabix = temp3.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  ASSIGN <temp2>-name TO <temp1>.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
GET REFERENCE OF <temp1> INTO lr_ref.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("table expression on a generically typed table, the field symbol is TYPE any", async () => {
    const abap = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  FIELD-SYMBOLS <cell> TYPE any.
  <cell> = <tab>[ 1 ].
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    const fixed = issues[0].getDefaultFix();
    expect(fixed).to.not.equal(undefined);
    const text = JSON.stringify(fixed);
    expect(text).to.include("TYPE any.");
    expect(text).to.not.include("LIKE LINE OF <tab>");
  });

  it("table expression on a typed table, the field symbol stays LIKE LINE OF", async () => {
    const abap = `FORM bar.
  DATA lt_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA lv_cell TYPE i.
  lv_cell = lt_tab[ 1 ].
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(JSON.stringify(issues[0].getDefaultFix())).to.include("LIKE LINE OF lt_tab.");
  });

  it("table expression as a target on a generically typed table, the field symbol is TYPE any", async () => {
    const abap = `FORM bar.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  CLEAR <tab>[ 1 ].
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    const text = JSON.stringify(issues[0].getDefaultFix());
    expect(text).to.include("TYPE any.");
    expect(text).to.not.include("LIKE LINE OF <tab>");
  });

  it("table expression, two outlines in one statement get distinct field symbols", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row, name TYPE string, END OF ty_row.
  DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DATA lv_text TYPE string.
  lv_text = |{ lt_tab[ 1 ]-name }{ lt_tab[ 2 ]-name }|.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row, name TYPE string, END OF ty_row.
  DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  DATA lv_text TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_tab.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_tab INDEX 1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  FIELD-SYMBOLS <temp2> LIKE LINE OF lt_tab.
  DATA temp3 LIKE sy-tabix.
  temp3 = sy-tabix.
  READ TABLE lt_tab INDEX 2 ASSIGNING <temp2>.
  sy-tabix = temp3.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  lv_text = |{ <temp1>-name }{ <temp2>-name }|.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("table expression in IF, first operand, read in front of the IF", async () => {
    const abap = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_last TYPE i.
  IF lt_item[ lv_last ] = 'A' AND lv_last > 0.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_last TYPE i.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_item.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_item INDEX lv_last ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  IF <temp1> = 'A' AND lv_last > 0.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("table expression in IF behind AND, read only when the operands in front hold", async () => {
    const abap = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_last TYPE i.
  lv_last = lines( lt_item ).
  IF lv_last > 0 AND lt_item[ lv_last ] = 'A'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_last TYPE i.
  lv_last = lines( lt_item ).
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_item.
  DATA temp2 LIKE sy-tabix.
  IF lv_last > 0.
    temp2 = sy-tabix.
    READ TABLE lt_item INDEX lv_last ASSIGNING <temp1>.
    sy-tabix = temp2.
    IF sy-subrc <> 0.
      RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
    ENDIF.
  ENDIF.
  IF lv_last > 0 AND <temp1> = 'A'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("table expression in IF behind OR, read only when the operand in front is false", async () => {
    const abap = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  IF lt_item IS INITIAL OR lt_item[ 1 ] = 'A'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_item.
  DATA temp2 LIKE sy-tabix.
  IF NOT ( lt_item IS INITIAL ).
    temp2 = sy-tabix.
    READ TABLE lt_item INDEX 1 ASSIGNING <temp1>.
    sy-tabix = temp2.
    IF sy-subrc <> 0.
      RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
    ENDIF.
  ENDIF.
  IF lt_item IS INITIAL OR <temp1> = 'A'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("table expression in IF, nested in parentheses behind AND and OR", async () => {
    const abap = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_last TYPE i.
  DATA lv_token TYPE string.
  IF lv_last > 0 AND ( lv_token = 'ASC' OR lv_token = 'DESC' AND lv_last = 1 OR ( lv_token = 'KEY' AND lt_item[ lv_last ] = 'PRIMARY' ) ).
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_last TYPE i.
  DATA lv_token TYPE string.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_item.
  DATA temp2 LIKE sy-tabix.
  IF lv_last > 0 AND NOT ( lv_token = 'ASC' ) AND NOT ( lv_token = 'DESC' AND lv_last = 1 ) AND lv_token = 'KEY'.
    temp2 = sy-tabix.
    READ TABLE lt_item INDEX lv_last ASSIGNING <temp1>.
    sy-tabix = temp2.
    IF sy-subrc <> 0.
      RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
    ENDIF.
  ENDIF.
  IF lv_last > 0 AND ( lv_token = 'ASC' OR lv_token = 'DESC' AND lv_last = 1 OR ( lv_token = 'KEY' AND <temp1> = 'PRIMARY' ) ).
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("table expression in IF behind AND, NOT on the compare", async () => {
    const abap = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_last TYPE i.
  IF lv_last > 0 AND NOT lt_item[ lv_last ] = 'A'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_last TYPE i.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_item.
  DATA temp2 LIKE sy-tabix.
  IF lv_last > 0.
    temp2 = sy-tabix.
    READ TABLE lt_item INDEX lv_last ASSIGNING <temp1>.
    sy-tabix = temp2.
    IF sy-subrc <> 0.
      RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
    ENDIF.
  ENDIF.
  IF lv_last > 0 AND NOT <temp1> = 'A'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("table expression in IF behind AND, the operand in front has its own table expression, outlined first", async () => {
    const abap = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  IF lt_item[ 1 ] = 'A' AND lt_item[ 2 ] = 'B'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_item.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_item INDEX 1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  FIELD-SYMBOLS <temp2> LIKE LINE OF lt_item.
  DATA temp3 LIKE sy-tabix.
  IF <temp1> = 'A'.
    temp3 = sy-tabix.
    READ TABLE lt_item INDEX 2 ASSIGNING <temp2>.
    sy-tabix = temp3.
    IF sy-subrc <> 0.
      RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
    ENDIF.
  ENDIF.
  IF <temp1> = 'A' AND <temp2> = 'B'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("table expression in IF behind a functional method call, not repeated in a guard", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS check RETURNING VALUE(rv) TYPE abap_bool.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD check.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  IF lcl=>check( ) = abap_true AND lt_item[ 1 ] = 'A'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS check RETURNING VALUE(rv) TYPE abap_bool.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD check.
  ENDMETHOD.
ENDCLASS.
FORM bar.
  DATA lt_item TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  FIELD-SYMBOLS <temp1> LIKE LINE OF lt_item.
  DATA temp2 LIKE sy-tabix.
  temp2 = sy-tabix.
  READ TABLE lt_item INDEX 1 ASSIGNING <temp1>.
  sy-tabix = temp2.
  IF sy-subrc <> 0.
    RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
  ENDIF.
  IF lcl=>check( ) = abap_true AND <temp1> = 'A'.
    WRITE 'ok'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("IS INSTANCE OF in IF, cast in a TRY", async () => {
    const abap = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  IF lo_obj IS INSTANCE OF lcl_case.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  DATA temp1 TYPE REF TO lcl_case.
  DATA temp2 TYPE abap_bool.
  TRY.
      temp1 ?= lo_obj.
      temp2 = boolc( temp1 IS BOUND ).
    CATCH cx_sy_move_cast_error.
      temp2 = abap_false.
  ENDTRY.
  IF temp2 = abap_true.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("IS NOT INSTANCE OF in IF", async () => {
    const abap = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  IF lo_obj IS NOT INSTANCE OF lcl_case.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  DATA temp1 TYPE REF TO lcl_case.
  DATA temp2 TYPE abap_bool.
  TRY.
      temp1 ?= lo_obj.
      temp2 = boolc( temp1 IS BOUND ).
    CATCH cx_sy_move_cast_error.
      temp2 = abap_false.
  ENDTRY.
  IF temp2 = abap_false.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("NOT ... IS INSTANCE OF, combined with another condition", async () => {
    const abap = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  IF lo_obj IS BOUND AND NOT lo_obj IS INSTANCE OF lcl_case.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  DATA temp1 TYPE REF TO lcl_case.
  DATA temp2 TYPE abap_bool.
  TRY.
      temp1 ?= lo_obj.
      temp2 = boolc( temp1 IS BOUND ).
    CATCH cx_sy_move_cast_error.
      temp2 = abap_false.
  ENDTRY.
  IF lo_obj IS BOUND AND NOT temp2 = abap_true.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("IS INSTANCE OF in ELSEIF, outlined before the IF", async () => {
    const abap = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  IF 1 = 2.
    WRITE / 'foo'.
  ELSEIF lo_obj IS INSTANCE OF lcl_case.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    const expected = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  DATA temp1 TYPE REF TO lcl_case.
  DATA temp2 TYPE abap_bool.
  TRY.
      temp1 ?= lo_obj.
      temp2 = boolc( temp1 IS BOUND ).
    CATCH cx_sy_move_cast_error.
      temp2 = abap_false.
  ENDTRY.
  IF 1 = 2.
    WRITE / 'foo'.
  ELSEIF temp2 = abap_true.
    WRITE / 'hello'.
  ENDIF.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("IS INSTANCE OF in CHECK", async () => {
    const abap = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  CHECK lo_obj IS INSTANCE OF lcl_case.
ENDFORM.`;

    const expected = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  DATA temp1 TYPE REF TO lcl_case.
  DATA temp2 TYPE abap_bool.
  TRY.
      temp1 ?= lo_obj.
      temp2 = boolc( temp1 IS BOUND ).
    CATCH cx_sy_move_cast_error.
      temp2 = abap_false.
  ENDTRY.
  CHECK temp2 = abap_true.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("IS INSTANCE OF, two in one IF", async () => {
    const abap = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  IF lo_obj IS INSTANCE OF lcl_case OR lo_obj IS INSTANCE OF lcl_case.
  ENDIF.
ENDFORM.`;

    const expected = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  DATA temp1 TYPE REF TO lcl_case.
  DATA temp2 TYPE abap_bool.
  TRY.
      temp1 ?= lo_obj.
      temp2 = boolc( temp1 IS BOUND ).
    CATCH cx_sy_move_cast_error.
      temp2 = abap_false.
  ENDTRY.
  DATA temp3 TYPE REF TO lcl_case.
  DATA temp4 TYPE abap_bool.
  TRY.
      temp3 ?= lo_obj.
      temp4 = boolc( temp3 IS BOUND ).
    CATCH cx_sy_move_cast_error.
      temp4 = abap_false.
  ENDTRY.
  IF temp2 = abap_true OR temp4 = abap_true.
  ENDIF.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("IS INSTANCE OF in WHILE, checked on every pass", async () => {
    const abap = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  WHILE lo_obj IS INSTANCE OF lcl_case.
    CLEAR lo_obj.
  ENDWHILE.
ENDFORM.`;
    const expected = `CLASS lcl_case DEFINITION.
ENDCLASS.
CLASS lcl_case IMPLEMENTATION.
ENDCLASS.
FORM bar.
  DATA lo_obj TYPE REF TO object.
  DO.
    DATA temp1 TYPE REF TO lcl_case.
    DATA temp2 TYPE abap_bool.
    TRY.
        temp1 ?= lo_obj.
        temp2 = boolc( temp1 IS BOUND ).
      CATCH cx_sy_move_cast_error.
        temp2 = abap_false.
    ENDTRY.
    IF temp2 = abap_true.
    ELSE.
      EXIT.
    ENDIF.
    CLEAR lo_obj.
  ENDDO.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("WHILE, a table expression behind a guard, read on every pass inside the guard", async () => {
    const abap = `FORM foo.
  DATA it TYPE string_table.
  DATA lv_idx TYPE i VALUE 2.
  WHILE lines( it ) >= lv_idx AND it[ lv_idx ] = \`*\`.
    lv_idx = lv_idx + 1.
  ENDWHILE.
ENDFORM.`;
    const expected = `FORM foo.
  DATA it TYPE string_table.
  DATA lv_idx TYPE i VALUE 2.
  DO.
    FIELD-SYMBOLS <temp1> LIKE LINE OF it.
    DATA temp2 LIKE sy-tabix.
    IF lines( it ) >= lv_idx.
      temp2 = sy-tabix.
      READ TABLE it INDEX lv_idx ASSIGNING <temp1>.
      sy-tabix = temp2.
      IF sy-subrc <> 0.
        RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
      ENDIF.
    ENDIF.
    IF lines( it ) >= lv_idx AND <temp1> = \`*\`.
    ELSE.
      EXIT.
    ENDIF.
    lv_idx = lv_idx + 1.
  ENDDO.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("WHILE line_exists( ), read on every pass", async () => {
    const abap = `FORM foo.
  DATA it TYPE string_table.
  WHILE line_exists( it[ table_line = \`a\` ] ).
    DELETE it INDEX 1.
  ENDWHILE.
ENDFORM.`;
    const expected = `FORM foo.
  DATA it TYPE string_table.
  DO.
    DATA temp1 LIKE sy-subrc.
    READ TABLE it WITH KEY table_line = \`a\` TRANSPORTING NO FIELDS.
    temp1 = sy-subrc.
    IF temp1 = 0.
    ELSE.
      EXIT.
    ENDIF.
    DELETE it INDEX 1.
  ENDDO.
ENDFORM.`;
    testFixAll(abap, expected);
  });

  it("WHILE, the first step only rewrites it into DO", async () => {
    const abap = `FORM foo.
  DATA it TYPE string_table.
  WHILE line_exists( it[ table_line = \`a\` ] ).
    DELETE it INDEX 1.
  ENDWHILE.
ENDFORM.`;
    const expected = `FORM foo.
  DATA it TYPE string_table.
  DO.
    IF line_exists( it[ table_line = \`a\` ] ).
    ELSE.
      EXIT.
    ENDIF.
    DELETE it INDEX 1.
  ENDDO.
ENDFORM.`;
    testFix(abap, expected);
  });

  it("IS BOUND, no downport", async () => {
    const issues = await findIssues(`FORM bar.
  DATA lo_obj TYPE REF TO object.
  IF lo_obj IS BOUND.
  ENDIF.
ENDFORM.`);
    expect(issues.length).to.equal(0);
  });

  function ztabTransparent(): MemoryFile {
    return new MemoryFile("ztab.tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>ZTAB</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL0</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <TABNAME>ZTAB</TABNAME>
     <FIELDNAME>FIELD1</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <POSITION>0001</POSITION>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
    <DD03P>
     <TABNAME>ZTAB</TABNAME>
     <FIELDNAME>FIELD2</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <POSITION>0002</POSITION>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`);
  }

  it("INSERT dbtab FROM @( VALUE #( ) ), work area typed by the table", async () => {
    const abap = `FORM bar.
  DATA lv_text TYPE c LENGTH 10.
  INSERT ztab FROM @( VALUE #( field1 = lv_text ) ).
ENDFORM.`;

    const expected = `FORM bar.
  DATA lv_text TYPE c LENGTH 10.
  DATA temp1 TYPE ztab.
  temp1 = VALUE #( field1 = lv_text ).
  INSERT ztab FROM @temp1.
ENDFORM.`;

    testFix(abap, expected, [ztabTransparent()]);
  });

  it("INSERT dbtab FROM @( VALUE #( ) ) in a LOOP, all steps", async () => {
    const abap = `FORM bar.
  DATA lt_p TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_text TYPE c LENGTH 10.
  LOOP AT lt_p INTO DATA(ls_p).
    INSERT ztab FROM @( VALUE #(
      field1 = lv_text
      field2 = to_upper( ls_p ) ) ).
  ENDLOOP.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_p TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA lv_text TYPE c LENGTH 10.
  DATA ls_p LIKE LINE OF lt_p.
  LOOP AT lt_p INTO ls_p.
    DATA temp1 TYPE ztab.
    CLEAR temp1.
    temp1-field1 = lv_text.
    temp1-field2 = to_upper( ls_p ).
    INSERT ztab FROM temp1.
  ENDLOOP.
ENDFORM.`;

    testFixAll(abap, expected, [ztabTransparent()]);
  });

  it("MODIFY, UPDATE and DELETE dbtab FROM @( VALUE #( ) ), all steps", async () => {
    const abap = `FORM bar.
  DATA lv_text TYPE c LENGTH 10.
  MODIFY ztab FROM @( VALUE #( field1 = lv_text ) ).
  UPDATE ztab FROM @( VALUE #( field1 = lv_text ) ).
  DELETE ztab FROM @( VALUE #( field1 = lv_text ) ).
ENDFORM.`;

    const expected = `FORM bar.
  DATA lv_text TYPE c LENGTH 10.
  DATA temp1 TYPE ztab.
  CLEAR temp1.
  temp1-field1 = lv_text.
  MODIFY ztab FROM temp1.
  DATA temp2 TYPE ztab.
  CLEAR temp2.
  temp2-field1 = lv_text.
  UPDATE ztab FROM temp2.
  DATA temp3 TYPE ztab.
  CLEAR temp3.
  temp3-field1 = lv_text.
  DELETE ztab FROM temp3.
ENDFORM.`;

    testFixAll(abap, expected, [ztabTransparent()]);
  });

  it("INSERT INTO dbtab VALUES @( VALUE #( ) ), all steps", async () => {
    const abap = `FORM bar.
  DATA lv_text TYPE c LENGTH 10.
  INSERT INTO ztab VALUES @( VALUE #( field1 = lv_text ) ).
ENDFORM.`;

    const expected = `FORM bar.
  DATA lv_text TYPE c LENGTH 10.
  DATA temp1 TYPE ztab.
  CLEAR temp1.
  temp1-field1 = lv_text.
  INSERT INTO ztab VALUES temp1.
ENDFORM.`;

    testFixAll(abap, expected, [ztabTransparent()]);
  });

  it("MODIFY dbtab FROM TABLE @( VALUE #( ) ), table of the database table", async () => {
    const abap = `FORM bar.
  DATA lv_text TYPE c LENGTH 10.
  MODIFY ztab FROM TABLE @( VALUE #( ( field1 = lv_text ) ) ).
ENDFORM.`;

    const expected = `FORM bar.
  DATA lv_text TYPE c LENGTH 10.
  DATA temp1 TYPE STANDARD TABLE OF ztab WITH DEFAULT KEY.
  temp1 = VALUE #( ( field1 = lv_text ) ).
  MODIFY ztab FROM TABLE @temp1.
ENDFORM.`;

    testFix(abap, expected, [ztabTransparent()]);
  });

  it("INSERT dbtab FROM @( variable ), still outlined with DATA( )", async () => {
    const abap = `
DATA ls_row TYPE ztab.
INSERT ztab FROM @( ls_row ).`;

    const expected = `
DATA ls_row TYPE ztab.
DATA(temp1) = ls_row.
INSERT ztab FROM @temp1.`;

    testFix(abap, expected, [ztabTransparent()]);
  });

  it("INSERT dynamic dbtab FROM @( VALUE #( ) ), no fix", async () => {
    const abap = `FORM bar.
  DATA lv_name TYPE string.
  INSERT (lv_name) FROM @( VALUE #( field1 = lv_name ) ).
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("strip WITHOUT AUTHORITY-CHECK from CALL TRANSACTION", async () => {
    const abap = `CALL TRANSACTION 'PA20' WITHOUT AUTHORITY-CHECK AND SKIP FIRST SCREEN.`;
    const expected = `CALL TRANSACTION 'PA20' AND SKIP FIRST SCREEN.`;
    testFix(abap, expected);
  });

  it("strip WITHOUT AUTHORITY-CHECK from CALL TRANSACTION, no other clauses", async () => {
    const abap = `CALL TRANSACTION 'PA20' WITHOUT AUTHORITY-CHECK.`;
    const expected = `CALL TRANSACTION 'PA20'.`;
    testFix(abap, expected);
  });

  it("does not touch WITH AUTHORITY-CHECK on CALL TRANSACTION", async () => {
    const issues = await findIssues(`CALL TRANSACTION 'PA20' WITH AUTHORITY-CHECK AND SKIP FIRST SCREEN.`);
    expect(issues.length).to.equal(0);
  });


  it("OPEN CURSOR, remove @", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE c LENGTH 10,
         END OF ty_row.
  DATA lv_cursor TYPE cursor.
  DATA lv_text TYPE c LENGTH 10.
  OPEN CURSOR @lv_cursor FOR
    SELECT * FROM zfoo
      WHERE name = @lv_text.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE c LENGTH 10,
         END OF ty_row.
  DATA lv_cursor TYPE cursor.
  DATA lv_text TYPE c LENGTH 10.
  OPEN CURSOR lv_cursor FOR
    SELECT * FROM zfoo
      WHERE name = lv_text.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("OPEN CURSOR WITH HOLD, remove @", async () => {
    const abap = `FORM bar.
  DATA lv_cursor TYPE cursor.
  OPEN CURSOR WITH HOLD @lv_cursor FOR SELECT * FROM zfoo.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lv_cursor TYPE cursor.
  OPEN CURSOR WITH HOLD lv_cursor FOR SELECT * FROM zfoo.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("FETCH NEXT CURSOR, remove @", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE c LENGTH 10,
         END OF ty_row.
  DATA lv_cursor TYPE cursor.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  FETCH NEXT CURSOR @lv_cursor INTO TABLE @lt_rows PACKAGE SIZE 100.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE c LENGTH 10,
         END OF ty_row.
  DATA lv_cursor TYPE cursor.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  FETCH NEXT CURSOR lv_cursor INTO TABLE lt_rows PACKAGE SIZE 100.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("FETCH NEXT CURSOR, remove @, INTO structure and escaped PACKAGE SIZE", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE c LENGTH 10,
         END OF ty_row.
  DATA lv_cursor TYPE cursor.
  DATA ls_row TYPE ty_row.
  DATA lv_size TYPE i.
  FETCH NEXT CURSOR @lv_cursor INTO @ls_row PACKAGE SIZE @lv_size.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE c LENGTH 10,
         END OF ty_row.
  DATA lv_cursor TYPE cursor.
  DATA ls_row TYPE ty_row.
  DATA lv_size TYPE i.
  FETCH NEXT CURSOR lv_cursor INTO ls_row PACKAGE SIZE lv_size.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("CLOSE CURSOR, remove @", async () => {
    const abap = `FORM bar.
  DATA lv_cursor TYPE cursor.
  CLOSE CURSOR @lv_cursor.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lv_cursor TYPE cursor.
  CLOSE CURSOR lv_cursor.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("cursor statements, remove @, all", async () => {
    const abap = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE c LENGTH 10,
         END OF ty_row.
  DATA lv_cursor TYPE cursor.
  DATA lv_text TYPE c LENGTH 10.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  OPEN CURSOR @lv_cursor FOR
    SELECT * FROM zfoo
      WHERE name = @lv_text.
  FETCH NEXT CURSOR @lv_cursor INTO TABLE @lt_rows PACKAGE SIZE 100.
  CLOSE CURSOR @lv_cursor.
ENDFORM.`;

    const expected = `FORM bar.
  TYPES: BEGIN OF ty_row,
           name TYPE c LENGTH 10,
         END OF ty_row.
  DATA lv_cursor TYPE cursor.
  DATA lv_text TYPE c LENGTH 10.
  DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
  OPEN CURSOR lv_cursor FOR
    SELECT * FROM zfoo
      WHERE name = lv_text.
  FETCH NEXT CURSOR lv_cursor INTO TABLE lt_rows PACKAGE SIZE 100.
  CLOSE CURSOR lv_cursor.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("OPEN CURSOR, outline @DATA", async () => {
    const abap = `FORM bar.
  OPEN CURSOR @DATA(lv_cursor) FOR SELECT * FROM zfoo.
  CLOSE CURSOR @lv_cursor.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lv_cursor TYPE cursor.
  OPEN CURSOR lv_cursor FOR SELECT * FROM zfoo.
  CLOSE CURSOR lv_cursor.
ENDFORM.`;

    testFixAll(abap, expected);
  });

  it("cursor statements without @, no downport", async () => {
    const abap = `FORM bar.
  DATA lv_cursor TYPE cursor.
  DATA lt_rows TYPE STANDARD TABLE OF zfoo WITH DEFAULT KEY.
  OPEN CURSOR lv_cursor FOR SELECT * FROM zfoo.
  FETCH NEXT CURSOR lv_cursor INTO TABLE lt_rows PACKAGE SIZE 100.
  CLOSE CURSOR lv_cursor.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(0);
  });

  it("READ TABLE INTO inline DATA, voided table", async () => {
    const abap = `FORM bar.
  DATA lt_parts TYPE string_table.
  READ TABLE lt_parts INTO DATA(lv_part1) INDEX 1.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_parts TYPE string_table.
  DATA lv_part1 LIKE LINE OF lt_parts.
  READ TABLE lt_parts INTO lv_part1 INDEX 1.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("READ TABLE WITH KEY INTO inline DATA, voided table", async () => {
    const abap = `FORM bar.
  DATA lt_parts TYPE string_table.
  READ TABLE lt_parts INTO DATA(lv_part) WITH KEY table_line = \`A\`.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_parts TYPE string_table.
  DATA lv_part LIKE LINE OF lt_parts.
  READ TABLE lt_parts INTO lv_part WITH KEY table_line = \`A\`.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("READ TABLE REFERENCE INTO inline DATA, voided table", async () => {
    const abap = `FORM bar.
  DATA lt_parts TYPE string_table.
  READ TABLE lt_parts REFERENCE INTO DATA(lr_part) INDEX 1.
ENDFORM.`;

    const expected = `FORM bar.
  DATA lt_parts TYPE string_table.
  DATA temp1 LIKE LINE OF lt_parts.
  DATA lr_part LIKE REF TO temp1.
  READ TABLE lt_parts REFERENCE INTO lr_part INDEX 1.
ENDFORM.`;

    testFix(abap, expected);
  });

  it("READ TABLE INTO inline DATA, voided table, open abap", async () => {
    const abap = `FORM bar.
  DATA lt_parts TYPE string_table.
  READ TABLE lt_parts INTO DATA(lv_part1) INDEX 1.
ENDFORM.`;

    const issues = await findIssues(abap, Version.OpenABAP);
    expect(issues.length).to.equal(0);
  });

  it("inline DATA of a voided type which cannot be outlined, issue without fix", async () => {
    const abap = `FORM bar.
  cl_voided=>get( IMPORTING ev_value = DATA(lv_value) ).
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Cannot downport, type of lv_value is void");
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("VALUE # passed to a parameter of a voided type name, typed with the name", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING t_arg TYPE string_table.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
  METHOD run.
    foo( t_arg = VALUE #( ( \`A\` ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING t_arg TYPE string_table.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
  METHOD run.
    DATA temp1 TYPE string_table.
    CLEAR temp1.
    INSERT \`A\` INTO TABLE temp1.
    foo( t_arg = temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("VALUE # of a voided type, issue without fix", async () => {
    const abap = `FORM bar.
  cl_voided=>foo( t_arg = VALUE #( ( \`A\` ) ) ).
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Cannot downport, inferred type is void");
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("inline DATA from a method returning a voided type name, outlined with the name", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS item RETURNING VALUE(rs) TYPE bapi2017_gm_item_create.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD item.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA(ls_item) = lcl=>item( ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS item RETURNING VALUE(rs) TYPE bapi2017_gm_item_create.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD item.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA ls_item TYPE bapi2017_gm_item_create.
  ls_item = lcl=>item( ).`;
    testFix(abap, expected);
  });

  it("inline DATA as EXPORTING actual of a voided type name, outlined with the name", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get EXPORTING ev TYPE lgort_d.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>get( IMPORTING ev = DATA(lv_lgort) ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get EXPORTING ev TYPE lgort_d.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lv_lgort TYPE lgort_d.
  lcl=>get( IMPORTING ev = lv_lgort ).`;
    testFix(abap, expected);
  });

  it("COND # passed to a parameter of a voided type name, typed with the name", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING iv TYPE lgort_d.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lv_a TYPE c LENGTH 4.
  lcl=>take( COND #( WHEN lv_a IS INITIAL THEN 'A' ELSE lv_a ) ).`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING iv TYPE lgort_d.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD take.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lv_a TYPE c LENGTH 4.
  DATA temp1 TYPE lgort_d.
  IF lv_a IS INITIAL.
    temp1 = 'A'.
  ELSE.
    temp1 = lv_a.
  ENDIF.
  lcl=>take( temp1 ).`;
    testFix(abap, expected);
  });

  it("inline DATA from a method of a voided class, still issue without fix", async () => {
    const abap = `FORM bar.
  DATA(lv) = cl_voided=>meth( ).
ENDFORM.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Cannot downport, type of lv is void");
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("READ TABLE INTO inline DATA, table of a voided type name, row stays LIKE LINE OF", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING it TYPE voided_tt.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    READ TABLE it INDEX 1 INTO DATA(ls_row).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING it TYPE voided_tt.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA ls_row LIKE LINE OF it.
    READ TABLE it INDEX 1 INTO ls_row.
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # of a row of a table of a voided type name, still issue without fix", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING it TYPE voided_tt.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    LOOP AT it INTO DATA(ls_row).
      ls_row = CONV #( ls_row ).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.be.greaterThan(0);
    expect(issues.some(i => i.getMessage().includes("TYPE voided_tt"))).to.equal(false);
  });

  it("issue without fix only when nothing else can be downported", async () => {
    const abap = `FORM bar.
  DATA lt_parts TYPE string_table.
  cl_voided=>get( IMPORTING ev_value = DATA(lv_value) ).
  READ TABLE lt_parts INTO DATA(lv_part1) INDEX 1.
ENDFORM.`;

    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Outline DATA");
  });

  it("CONV # for a generic clike parameter, type as string", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE clike.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    lcl=>take( CONV #( lv_name ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE clike.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    DATA temp1 TYPE string.
    temp1 = lv_name.
    lcl=>take( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a generic csequence parameter, type as string", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE csequence.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    lcl=>take( CONV #( lv_name ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE csequence.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    DATA temp1 TYPE string.
    temp1 = lv_name.
    lcl=>take( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a generic xsequence parameter, type as xstring", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE xsequence.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    lcl=>take( CONV #( lv_name ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE xsequence.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    DATA temp1 TYPE xstring.
    temp1 = lv_name.
    lcl=>take( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a generic clike parameter, inside boolc( ) and NOT", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE clike RETURNING VALUE(rv) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    DATA lv_ok TYPE abap_bool.
    lv_ok = boolc( NOT lcl=>take( CONV #( lv_name ) ) IS INITIAL ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE clike RETURNING VALUE(rv) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    DATA lv_ok TYPE abap_bool.
    DATA temp1 TYPE string.
    temp1 = lv_name.
    lv_ok = boolc( NOT lcl=>take( temp1 ) IS INITIAL ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a generic clike parameter, table expression operand", async () => {
    const abap = `
TYPES char10 TYPE c LENGTH 10.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE clike RETURNING VALUE(rv) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lt_name TYPE STANDARD TABLE OF char10 WITH DEFAULT KEY.
    DATA lv_ok TYPE abap_bool.
    lv_ok = boolc( lcl=>take( CONV #( lt_name[ 1 ] ) ) IS NOT INITIAL ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
TYPES char10 TYPE c LENGTH 10.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE clike RETURNING VALUE(rv) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lt_name TYPE STANDARD TABLE OF char10 WITH DEFAULT KEY.
    DATA lv_ok TYPE abap_bool.
    DATA temp1 TYPE string.
    FIELD-SYMBOLS <temp1> LIKE LINE OF lt_name.
    DATA temp2 LIKE sy-tabix.
    temp2 = sy-tabix.
    READ TABLE lt_name INDEX 1 ASSIGNING <temp1>.
    sy-tabix = temp2.
    IF sy-subrc <> 0.
      RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
    ENDIF.
    temp1 = <temp1>.
    lv_ok = boolc( lcl=>take( temp1 ) IS NOT INITIAL ).
  ENDMETHOD.
ENDCLASS.`;
    testFixAll(abap, expected);
  });

  it("CONV # for a generic numeric parameter, type as decfloat34", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE numeric.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_int TYPE i.
    lcl=>take( CONV #( lv_int ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE numeric.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_int TYPE i.
    DATA temp1 TYPE decfloat34.
    temp1 = lv_int.
    lcl=>take( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a generic simple parameter, type not known, no fix", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE simple.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_name TYPE c LENGTH 10.
    lcl=>take( CONV #( lv_name ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Downport CONV, type of # not known");
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("CONV # for a generic simple parameter, keep the type of a typed argument", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE simple.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_int TYPE i.
    lcl=>take( CONV #( lv_int ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE simple.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA lv_int TYPE i.
    DATA temp1 TYPE i.
    temp1 = lv_int.
    lcl=>take( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a decfloat16 parameter, positional", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE decfloat16.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    lcl=>take( CONV #( \`1\` ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE decfloat16.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA temp1 TYPE decfloat16.
    temp1 = \`1\`.
    lcl=>take( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a decfloat16 parameter, named", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE decfloat16.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    lcl=>take( val = CONV #( \`1\` ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE decfloat16.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA temp1 TYPE decfloat16.
    temp1 = \`1\`.
    lcl=>take( val = temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a decfloat34 parameter, positional", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE decfloat34.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    lcl=>take( CONV #( \`1\` ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE decfloat34.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA temp1 TYPE decfloat34.
    temp1 = \`1\`.
    lcl=>take( temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a decfloat34 parameter, named", async () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE decfloat34.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    lcl=>take( val = CONV #( \`1\` ) ).
  ENDMETHOD.
ENDCLASS.`;
    const expected = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS take IMPORTING val TYPE decfloat34.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD take.
    DATA temp1 TYPE decfloat34.
    temp1 = \`1\`.
    lcl=>take( val = temp1 ).
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("CONV # for a decfloat34 target", async () => {
    const abap = `
DATA lv TYPE decfloat34.
lv = CONV #( \`1\` ).`;
    const expected = `
DATA lv TYPE decfloat34.
DATA temp1 TYPE decfloat34.
temp1 = \`1\`.
lv = temp1.`;
    testFix(abap, expected);
  });

});

describe("Rule: downport, ABAP language version", () => {

  const clas = `CLASS zcl_lang DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
ENDCLASS.
CLASS zcl_lang IMPLEMENTATION.
ENDCLASS.`;

  function clasXML(unicode: string) {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_LANG</CLSNAME>
    <LANGU>E</LANGU>
    <STATE>1</STATE>
    <UNICODE>${unicode}</UNICODE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  function run(files: MemoryFile[], version = Version.v702) {
    const reg = new Registry(buildConfig(version)).addFiles(files);
    reg.parse();
    const issues = new Downport().initialize(reg).run(reg.getFirstObject()!);
    return {reg, issues};
  }

  it("ABAP for Cloud Development becomes standard ABAP", () => {
    const {reg, issues} = run([new MemoryFile("zcl_lang.clas.abap", clas), new MemoryFile("zcl_lang.clas.xml", clasXML("5"))]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("ABAP for Cloud Development");
    applyEditSingle(reg, issues[0].getDefaultFix()!);
    const raw = reg.getFileByName("zcl_lang.clas.xml")!.getRaw();
    expect(raw).to.include("<UNICODE>X</UNICODE>");
    expect(raw).to.include("<CLSNAME>ZCL_LANG</CLSNAME>");
  });

  it("ABAP for Key Users in ABAP_LANGU_VERSION becomes standard ABAP", () => {
    const intf = `INTERFACE zif_lang PUBLIC.
ENDINTERFACE.`;
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_INTF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOINTERF>
    <CLSNAME>ZIF_LANG</CLSNAME>
    <ABAP_LANGU_VERSION>2</ABAP_LANGU_VERSION>
   </VSEOINTERF>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const {reg, issues} = run([new MemoryFile("zif_lang.intf.abap", intf), new MemoryFile("zif_lang.intf.xml", xml)]);
    expect(issues.length).to.equal(1);
    applyEditSingle(reg, issues[0].getDefaultFix()!);
    expect(reg.getFileByName("zif_lang.intf.xml")!.getRaw()).to.include("<ABAP_LANGU_VERSION>X</ABAP_LANGU_VERSION>");
  });

  it("standard ABAP stays", () => {
    const {issues} = run([new MemoryFile("zcl_lang.clas.abap", clas), new MemoryFile("zcl_lang.clas.xml", clasXML("X"))]);
    expect(issues.length).to.equal(0);
  });

  it("not when downporting to another release", () => {
    const {issues} = run([new MemoryFile("zcl_lang.clas.abap", clas), new MemoryFile("zcl_lang.clas.xml", clasXML("5"))], Version.v750);
    expect(issues.length).to.equal(0);
  });
});

describe("Rule: downport, tableExpressionNotFound", () => {
  // cx_sy_itab_line_not_found came with 7.40, a 7.02 system has to raise something else
  function testFixNotFound(input: string, expected: string, tableExpressionNotFound: string | undefined) {
    const rule = new Downport();
    const conf = rule.getConfig();
    conf.tableExpressionNotFound = tableExpressionNotFound;
    rule.setConfig(conf);
    testRuleFixCount(input, expected, rule, buildConfig(Version.v702), undefined, false, 1);
  }

  const types = `
TYPES: BEGIN OF ty_type,
         foo TYPE i,
       END OF ty_type.
DATA tab TYPE STANDARD TABLE OF ty_type WITH DEFAULT KEY.`;

  it("source position", () => {
    const abap = types + `
WRITE tab[ foo = 2 ]-foo.`;
    const expected = types + `
FIELD-SYMBOLS <temp1> LIKE LINE OF tab.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE tab WITH KEY foo = 2 ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  ASSERT 1 = 0.
ENDIF.
WRITE <temp1>-foo.`;
    testFixNotFound(abap, expected, "ASSERT 1 = 0.");
  });

  it("target position", () => {
    const abap = types + `
tab[ foo = 2 ]-foo = 3.`;
    const expected = types + `
FIELD-SYMBOLS <temp1> LIKE LINE OF tab.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE tab WITH KEY foo = 2 ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE zcx_line_not_found.
ENDIF.
<temp1>-foo = 3.`;
    testFixNotFound(abap, expected, "RAISE EXCEPTION TYPE zcx_line_not_found.");
  });

  it("REF of a table expression", () => {
    const abap = types + `
DATA ref TYPE REF TO ty_type.
ref = REF #( tab[ 1 ] ).`;
    const expected = types + `
DATA ref TYPE REF TO ty_type.
ASSIGN tab[ 1 ] TO FIELD-SYMBOL(<temp1>).
IF sy-subrc <> 0.
  ASSERT 1 = 0.
ENDIF.
GET REFERENCE OF <temp1> INTO ref.`;
    testFixNotFound(abap, expected, "ASSERT 1 = 0.");
  });

  it("REF of a table expression OPTIONAL, nothing is raised", () => {
    const abap = types + `
DATA ref TYPE REF TO ty_type.
ref = REF #( tab[ 1 ] OPTIONAL ).`;
    const expected = types + `
DATA ref TYPE REF TO ty_type.
ASSIGN tab[ 1 ] TO FIELD-SYMBOL(<temp1>).
IF sy-subrc = 0.
  GET REFERENCE OF <temp1> INTO ref.
ELSE.
  CLEAR ref.
ENDIF.`;
    testFixNotFound(abap, expected, "ASSERT 1 = 0.");
  });

  it("not set in the configuration, the exception of the table expression", () => {
    const abap = types + `
WRITE tab[ foo = 2 ]-foo.`;
    const expected = types + `
FIELD-SYMBOLS <temp1> LIKE LINE OF tab.
DATA temp2 LIKE sy-tabix.
temp2 = sy-tabix.
READ TABLE tab WITH KEY foo = 2 ASSIGNING <temp1>.
sy-tabix = temp2.
IF sy-subrc <> 0.
  RAISE EXCEPTION TYPE cx_sy_itab_line_not_found.
ENDIF.
WRITE <temp1>-foo.`;
    testFixNotFound(abap, expected, undefined);
  });

  it("TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    lv_text = lt_tab[ key = 1 ]-text.
    WRITE lv_text.
  CATCH cx_sy_itab_line_not_found.
    lv_text = 'none'.
ENDTRY.`;
    const expected = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
IF line_exists( lt_tab[ key = 1 ] ).
    lv_text = lt_tab[ key = 1 ]-text.
    WRITE lv_text.
  ELSE.
    lv_text = 'none'.
ENDIF.`;
    testFix(abap, expected);
  });

  it("TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( ), inline declaration of the row", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    DATA(ls_row) = lt_tab[ key = 1 ].
  CATCH cx_sy_itab_line_not_found.
    CLEAR lv_text.
ENDTRY.`;
    const expected = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
IF line_exists( lt_tab[ key = 1 ] ).
    DATA(ls_row) = lt_tab[ key = 1 ].
  ELSE.
    CLEAR lv_text.
ENDIF.`;
    testFix(abap, expected);
  });

  it("TRY with CATCH cx_sy_itab_line_not_found, INTO, not to IF", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    lv_text = lt_tab[ key = 1 ]-text.
  CATCH cx_sy_itab_line_not_found INTO DATA(lx_error).
    lv_text = lx_error->get_text( ).
ENDTRY.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.not.include("Downport, TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )");
  });

  it("TRY with CATCH cx_sy_itab_line_not_found, two classes, not to IF", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    lv_text = lt_tab[ key = 1 ]-text.
  CATCH cx_sy_itab_line_not_found cx_sy_conversion_no_number.
    CLEAR lv_text.
ENDTRY.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.not.include("Downport, TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )");
  });

  it("TRY with CATCH cx_sy_itab_line_not_found, two CATCH blocks, not to IF", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    lv_text = lt_tab[ key = 1 ]-text.
  CATCH cx_sy_itab_line_not_found.
    CLEAR lv_text.
  CATCH cx_sy_conversion_no_number.
    CLEAR lv_text.
ENDTRY.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.not.include("Downport, TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )");
  });

  it("TRY with CATCH cx_sy_itab_line_not_found, CLEANUP, not to IF", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    lv_text = lt_tab[ key = 1 ]-text.
  CATCH cx_sy_itab_line_not_found.
    CLEAR lv_text.
  CLEANUP.
    CLEAR lv_text.
ENDTRY.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.not.include("Downport, TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )");
  });

  it("TRY with CATCH cx_sy_itab_line_not_found, a superclass, not to IF", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    lv_text = lt_tab[ key = 1 ]-text.
  CATCH cx_sy_itab_error.
    CLEAR lv_text.
ENDTRY.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.not.include("Downport, TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )");
  });

  it("TRY with CATCH cx_sy_itab_line_not_found, two table expressions, not to IF", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    lv_text = lt_tab[ key = 1 ]-text.
    lv_text = lt_tab[ key = 2 ]-text.
  CATCH cx_sy_itab_line_not_found.
    CLEAR lv_text.
ENDTRY.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.not.include("Downport, TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )");
  });

  it("TRY with CATCH cx_sy_itab_line_not_found, not the first statement, not to IF", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    CLEAR lv_text.
    lv_text = lt_tab[ key = 1 ]-text.
  CATCH cx_sy_itab_line_not_found.
    CLEAR lv_text.
ENDTRY.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.not.include("Downport, TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )");
  });

  it("TRY with CATCH cx_sy_itab_line_not_found, OPTIONAL, not to IF", async () => {
    const abap = `TYPES: BEGIN OF ty_row,
         key  TYPE i,
         text TYPE string,
       END OF ty_row.
DATA lt_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lv_text TYPE string.
TRY.
    lv_text = VALUE #( lt_tab[ key = 1 ]-text OPTIONAL ).
  CATCH cx_sy_itab_line_not_found.
    CLEAR lv_text.
ENDTRY.`;
    const issues = await findIssues(abap);
    expect(issues.map(i => i.getMessage())).to.not.include("Downport, TRY with CATCH cx_sy_itab_line_not_found to IF line_exists( )");
  });

});
