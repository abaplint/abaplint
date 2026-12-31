import {expect} from "chai";
import {Config, MemoryFile, Registry} from "../../src";
import {NoExceptions, NoExceptionsConf} from "../../src/rules";

const exceptionClass = (name: string, sup?: string) => new MemoryFile(name + ".clas.abap", `CLASS ${name} DEFINITION PUBLIC ${sup ? "INHERITING FROM " + sup : ""} CREATE PUBLIC.
  PUBLIC SECTION.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
ENDCLASS.`);

const globals = [
  exceptionClass("cx_root"),
  exceptionClass("cx_static_check", "cx_root"),
  exceptionClass("cx_dynamic_check", "cx_root"),
  exceptionClass("cx_no_check", "cx_root"),
  exceptionClass("zcx_static", "cx_static_check"),
  exceptionClass("zcx_sub", "zcx_static"),
  exceptionClass("zcx_other", "cx_static_check"),
  exceptionClass("zcx_dynamic", "cx_dynamic_check"),
  exceptionClass("zcx_nocheck", "cx_no_check"),
];

/** other code, its definitions are in lines that are not looked at */
const library = `INTERFACE lif_frame.
  METHODS run RAISING zcx_static.
  METHODS old EXCEPTIONS failed.
  METHODS quiet.
ENDINTERFACE.
CLASS lcl_lib DEFINITION.
  PUBLIC SECTION.
    METHODS stat RETURNING VALUE(r_val) TYPE i RAISING zcx_static.
    METHODS dyna RETURNING VALUE(r_val) TYPE i RAISING zcx_dynamic.
    METHODS noch RETURNING VALUE(r_val) TYPE i RAISING zcx_nocheck.
    METHODS classic IMPORTING i_val TYPE i OPTIONAL EXCEPTIONS failed broken.
    METHODS plain RETURNING VALUE(r_val) TYPE i.
ENDCLASS.
CLASS lcl_lib IMPLEMENTATION.
  METHOD stat.
  ENDMETHOD.
  METHOD dyna.
  ENDMETHOD.
  METHOD noch.
  ENDMETHOD.
  METHOD classic.
  ENDMETHOD.
  METHOD plain.
  ENDMETHOD.
ENDCLASS.
DEFINE raise_it.
  RAISE EXCEPTION TYPE zcx_static.
END-OF-DEFINITION.
`;

const own = (body: string) => `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS changed.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lo_lib TYPE REF TO lcl_lib.
    DATA lx_static TYPE REF TO zcx_static.
    DATA lv_val TYPE i.
${body}
  ENDMETHOD.
ENDCLASS.`;

async function run(files: MemoryFile[], conf: Partial<NoExceptionsConf>) {
  const reg = new Registry(Config.getDefault());
  reg.addFiles([...globals, ...files]);
  await reg.parseAsync();
  const rule = new NoExceptions();
  rule.setConfig({...new NoExceptionsConf(), enabled: true, ...conf});
  rule.initialize(reg);
  const ret: {row: number, message: string}[] = [];
  for (const obj of reg.getObjects()) {
    if (files.some(f => obj.getFiles().includes(f)) === false) {
      continue;
    }
    ret.push(...rule.run(obj).map(i => ({row: i.getStart().getRow(), message: i.getMessage()})));
  }
  return ret;
}

/** the messages of the code, without the ones of the library in front of it */
async function messages(abap: string, conf: Partial<NoExceptionsConf> = {}): Promise<string[]> {
  const found = await run([new MemoryFile("zfoo.prog.abap", library + abap)], conf);
  return found.filter(i => i.row >= library.split("\n").length).map(i => i.message);
}

const bad: {title: string, body: string, expected: string[]}[] = [
  {title: "RAISE EXCEPTION TYPE", body: "RAISE EXCEPTION TYPE zcx_static.", expected: ["Exception raised"]},
  {title: "RAISE EXCEPTION NEW", body: "RAISE EXCEPTION NEW zcx_static( ).", expected: ["Exception raised"]},
  {title: "RAISE EXCEPTION variable", body: "RAISE EXCEPTION lx_static.", expected: ["Exception raised"]},
  {title: "RAISE RESUMABLE EXCEPTION", body: "RAISE RESUMABLE EXCEPTION TYPE zcx_static.", expected: ["Exception raised"]},
  {title: "raised and caught in the same method", expected: ["Exception raised"],
    body: "TRY.\nRAISE EXCEPTION TYPE zcx_static.\nCATCH zcx_static.\nENDTRY."},
  {title: "RAISE in a macro", body: "raise_it.", expected: ["Exception raised"]},
  {title: "classic RAISE", body: "RAISE failed.", expected: ["Classic exception \"failed\""]},
  {title: "MESSAGE RAISING", body: "MESSAGE e001(zz) RAISING failed.", expected: ["Classic exception \"failed\""]},
  {title: "MESSAGE WITH RAISING", body: "MESSAGE e001(zz) WITH lv_val RAISING failed.", expected: ["Classic exception \"failed\""]},
  {title: "THROW in COND", expected: ["Exception \"zcx_static\" raised with THROW"],
    body: "lv_val = COND i( WHEN lv_val = 1 THEN 2 ELSE THROW zcx_static( ) )."},
  {title: "THROW in SWITCH, twice", expected: ["Exception \"zcx_static\" raised with THROW", "Exception \"zcx_other\" raised with THROW"],
    body: "lv_val = SWITCH i( lv_val WHEN 1 THEN THROW zcx_static( ) ELSE THROW zcx_other( ) )."},
  {title: "static exception not caught", body: "lv_val = lo_lib->stat( ).", expected: ["Uncaught exception zcx_static"]},
  {title: "dynamic exception not caught", body: "lv_val = lo_lib->dyna( ).", expected: ["Uncaught exception zcx_dynamic"]},
  {title: "no_check exception not caught", body: "lv_val = lo_lib->noch( ).", expected: ["Uncaught exception zcx_nocheck"]},
  {title: "not caught in CATCH", expected: ["Uncaught exception zcx_static"],
    body: "TRY.\nlv_val = lo_lib->stat( ).\nCATCH cx_root.\nlv_val = lo_lib->stat( ).\nENDTRY."},
  {title: "classic exceptions not handled", body: "lo_lib->classic( ).", expected: ["Classic exceptions of \"classic\" not handled"]},
  {title: "classic exceptions, one missing", expected: ["EXCEPTIONS without OTHERS, not mapped: BROKEN"],
    body: "lo_lib->classic( EXCEPTIONS failed = 1 )."},
  {title: "function module without OTHERS", expected: ["EXCEPTIONS without OTHERS"],
    body: "CALL FUNCTION 'Z_UNKNOWN' EXCEPTIONS failed = 1."},
];

const good: {title: string, body: string}[] = [
  {title: "exception of other code caught", body: "TRY.\nlv_val = lo_lib->stat( ).\nCATCH zcx_static.\nENDTRY."},
  {title: "caught by the superclass", body: "TRY.\nlv_val = lo_lib->dyna( ) + lo_lib->noch( ).\nCATCH cx_root.\nENDTRY."},
  {title: "CLEANUP", body: "TRY.\nTRY.\nlv_val = lo_lib->stat( ).\nCLEANUP.\nCLEAR lv_val.\nENDTRY.\nCATCH zcx_static.\nENDTRY."},
  {title: "all classic exceptions listed", body: "lo_lib->classic( EXCEPTIONS failed = 1 broken = 2 )."},
  {title: "OTHERS", body: "lo_lib->classic( EXCEPTIONS OTHERS = 1 )."},
  {title: "RAISE EVENT", body: "RAISE EVENT changed."},
  {title: "RAISE SHORTDUMP", body: "RAISE SHORTDUMP TYPE zcx_static."},
  {title: "THROW SHORTDUMP", body: "lv_val = COND i( WHEN lv_val = 1 THEN 2 ELSE THROW SHORTDUMP zcx_static( ) )."},
  {title: "MESSAGE INTO", body: "DATA lv_text TYPE string.\nMESSAGE e001(zz) INTO lv_text."},
  {title: "call without exceptions", body: "lv_val = lo_lib->plain( )."},
];

/** a class that implements the interface and redefines a method of the superclass */
const framework = (run: string, old = "", quiet = "", redefined = "", foo = "") => `CLASS lcl DEFINITION INHERITING FROM lcl_lib.
  PUBLIC SECTION.
    INTERFACES lif_frame.
    METHODS stat REDEFINITION.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif_frame~run.
    DATA lv_val TYPE i.
    ${run}
  ENDMETHOD.
  METHOD lif_frame~old.
    ${old}
  ENDMETHOD.
  METHOD lif_frame~quiet.
    ${quiet}
  ENDMETHOD.
  METHOD stat.
    ${redefined}
  ENDMETHOD.
  METHOD foo.
    ${foo}
  ENDMETHOD.
ENDCLASS.`;

describe("Rule: no_exceptions", () => {

  it("off by default", async () => {
    expect(new NoExceptionsConf().enabled).to.equal(false);
    expect(await messages(own("RAISE EXCEPTION TYPE zcx_static."), {enabled: false})).to.deep.equal([]);
  });

  it("parser error, no crash", async () => {
    expect(await messages("sdf lksjdf lkj sdf")).to.deep.equal([]);
  });

  it("syntax error, statements are still reported", async () => {
    expect((await messages(own("RAISE EXCEPTION TYPE zcx_static.\nunknown = 2."))).length).to.equal(1);
  });

  for (const test of bad) {
    it("bad: " + test.title, async () => {
      const found = await messages(own(test.body));
      expect(found.length, found.join("\n")).to.equal(test.expected.length);
      test.expected.forEach((e, i) => expect(found[i]).to.contain(e));
    });
  }

  for (const test of good) {
    it("good: " + test.title, async () => {
      expect(await messages(own(test.body))).to.deep.equal([]);
    });
  }

  it("definitions, class and interface", async () => {
    const found = await messages(`INTERFACE lif.
  METHODS m1 RAISING zcx_static.
  METHODS m2 IMPORTING i_val TYPE i.
ENDINTERFACE.
CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    CLASS-METHODS m3 IMPORTING i_val TYPE i EXCEPTIONS failed.
    METHODS m4 ABSTRACT RAISING RESUMABLE(zcx_static).
    METHODS m5.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m3.
  ENDMETHOD.
  METHOD m5.
  ENDMETHOD.
ENDCLASS.`);
    expect(found).to.deep.equal([
      "Method \"m1\" declares exceptions with RAISING, return the error as a value",
      "Method \"m3\" declares exceptions with EXCEPTIONS, return the error as a value",
      "Method \"m4\" declares exceptions with RAISING, return the error as a value",
    ]);
  });

  it("outside of methods, not reported", async () => {
    expect(await messages(`FORM foo RAISING zcx_static.
  RAISE EXCEPTION TYPE zcx_static.
ENDFORM.
FORM bar.
  DATA lo_lib TYPE REF TO lcl_lib.
  lo_lib->stat( ).
  lo_lib->classic( ).
ENDFORM.`)).to.deep.equal([]);
  });

  it("allowRaisingIn, nothing is allowed without it", async () => {
    const found = await messages(framework("RAISE EXCEPTION TYPE zcx_static.", "RAISE failed.", "", "RAISE EXCEPTION TYPE zcx_static."));
    expect(found.length).to.equal(3);
  });

  it("allowRaisingIn, what is declared may be raised", async () => {
    const found = await messages(framework(
      "RAISE EXCEPTION TYPE zcx_sub.\nlv_val = COND i( WHEN lv_val = 1 THEN 2 ELSE THROW zcx_sub( ) ).\nstat( ).",
      "RAISE failed.\nMESSAGE e001(zz) RAISING failed.",
      "",
      "RAISE EXCEPTION TYPE zcx_static."), {allowRaisingIn: ["^LIF_", "^lcl_lib$"]});
    expect(found).to.deep.equal([]);
  });

  it("allowRaisingIn, what is not declared is reported", async () => {
    const found = await messages(framework(
      "RAISE EXCEPTION TYPE zcx_other.\nlv_val = COND i( WHEN lv_val = 1 THEN 2 ELSE THROW zcx_other( ) ).\ndyna( ).",
      "RAISE other.",
      "RAISE EXCEPTION TYPE zcx_static.",
      "RAISE EXCEPTION TYPE zcx_nocheck."), {allowRaisingIn: ["^lif_", "^lcl_lib$"]});
    expect(found.length, found.join("\n")).to.equal(6);
  });

  it("allowRaisingIn, the other methods of the class are checked", async () => {
    const found = await messages(framework("RAISE EXCEPTION TYPE zcx_static.", "", "", "RAISE EXCEPTION TYPE zcx_static.",
                                           "RAISE EXCEPTION TYPE zcx_static."), {allowRaisingIn: ["^lif_"]});
    expect(found.length, found.join("\n")).to.equal(2);
  });

  it("allowRaisingIn, implemented by an alias", async () => {
    const found = await messages(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_frame.
    ALIASES run FOR lif_frame~run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    RAISE EXCEPTION TYPE zcx_static.
  ENDMETHOD.
  METHOD lif_frame~old.
  ENDMETHOD.
  METHOD lif_frame~quiet.
  ENDMETHOD.
ENDCLASS.`, {allowRaisingIn: ["^lif_"]});
    expect(found).to.deep.equal([]);
  });

  it("allowRaisingIn, definitions in the interfaces themselves", async () => {
    const found = await run([new MemoryFile("zfoo.prog.abap", library)], {allowRaisingIn: ["^lif_"]});
    expect(found.length).to.equal(4);
    expect(found.every(f => f.row > 6)).to.equal(true);
  });

  it("allowRaisingIn, the interface is not known", async () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_unknown.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD if_unknown~run.
    RAISE EXCEPTION TYPE zcx_static.
  ENDMETHOD.
ENDCLASS.`;
    expect(await messages(abap, {allowRaisingIn: ["^if_"]})).to.deep.equal([]);
    expect((await messages(abap)).length).to.equal(1);
  });

  it("allowRaisingIn, the superclass is not known", async () => {
    const abap = `CLASS lcl DEFINITION INHERITING FROM cl_unknown.
  PUBLIC SECTION.
    METHODS run REDEFINITION.
    METHODS own.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    RAISE EXCEPTION TYPE zcx_static.
  ENDMETHOD.
  METHOD own.
    RAISE EXCEPTION TYPE zcx_static.
  ENDMETHOD.
ENDCLASS.`;
    expect((await messages(abap, {allowRaisingIn: ["^cl_unknown$"]})).length).to.equal(1);
    expect((await messages(abap)).length).to.equal(2);
  });

  it("allowRaisingIn, class in an include", async () => {
    const include = new MemoryFile("zincl.prog.abap", framework("RAISE EXCEPTION TYPE zcx_static.", "", "", "RAISE EXCEPTION TYPE zcx_static."));
    const xml = new MemoryFile("zincl.prog.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values><PROGDIR><NAME>ZINCL</NAME><SUBC>I</SUBC></PROGDIR></asx:values>
 </asx:abap>
</abapGit>`);
    const main = new MemoryFile("zmain.prog.abap", library + "INCLUDE zincl.");
    const found = await run([main, include, xml], {allowRaisingIn: ["^lif_", "^lcl_lib$"]});
    expect(found).to.deep.equal([]);
  });

});
