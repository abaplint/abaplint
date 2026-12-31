import {expect} from "chai";
import {PrefixIsCurrentClass, PrefixIsCurrentClassConf} from "../../src/rules";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";

async function run(abap: string, config?: PrefixIsCurrentClassConf): Promise<number> {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
  await reg.parseAsync();
  const rule = new PrefixIsCurrentClass();
  if (config) {
    rule.setConfig(config);
  }
  const issues = rule.initialize(reg).run(reg.getFirstObject()!);
  return issues.length;
}

describe("prefix is current class, default Config", () => {

  it("static reference to own class type", async () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
    PUBLIC SECTION.
      TYPES: BEGIN OF ty_foo,
               foo TYPE i,
             END OF ty_foo.
      METHODS foobar RETURNING VALUE(rv_string) TYPE zcl_foo=>ty_foo.
  ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(1);
  });

  it("static reference to own class type without class name", async () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
    PUBLIC SECTION.
      TYPES: BEGIN OF ty_foo,
               foo TYPE i,
             END OF ty_foo.
      METHODS foobar RETURNING VALUE(rv_string) TYPE ty_foo.
    PROTECTED SECTION.
      DATA mv_foo TYPE i.
  ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("static reference to own class in string and comment", async () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
    PUBLIC SECTION.
      METHODS foobar.
  ENDCLASS.
  CLASS zcl_foo IMPLEMENTATION.
    METHOD foobar.
      DATA(_string) = |zcl_foo=>foo( )|.
      WRITE: 'zcl_foo=>foo( )'.
      WRITE: 'foo'. " zcl_foo=>foo( )
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("static reference to own class in string template source", async () => {
    const abap = `CLASS lcl_moo DEFINITION.
    PUBLIC SECTION.
      METHODS abc.
    PROTECTED SECTION.
      CLASS-DATA mv_abc TYPE i.
  ENDCLASS.
  CLASS lcl_moo IMPLEMENTATION.
    METHOD abc.
      WRITE: | { lcl_moo=>mv_abc } |.
      WRITE: | { mv_abc } |.
      WRITE: |lcl_moo=>mv_abc{ 2 }lcl_moo=>mv_abc{ 3 }lcl_moo=>mv_abc{ 4 }|.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(1);
  });

  it("static reference to own class class-method", async () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
    PUBLIC SECTION.
      METHODS foobar.
      CLASS-METHODS moobar.
    PROTECTED SECTION.
      DATA mv_foo TYPE i.
  ENDCLASS.
  CLASS zcl_foo IMPLEMENTATION.
    METHOD foobar.
      zcl_foo=>moobar( ).
    ENDMETHOD.

    METHOD moobar.
      WRITE: '1'.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(1);
  });

  it("me-> reference instance method", async () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
    PUBLIC SECTION.
      METHODS foobar.
      METHODS moobar.
    PROTECTED SECTION.
      DATA mv_foo TYPE i.
  ENDCLASS.
  CLASS zcl_foo IMPLEMENTATION.
    METHOD foobar.
      me->moobar( ).
    ENDMETHOD.

    METHOD moobar.
      WRITE: '1'.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(1);
  });

  it("me-> reference instance attribute", async () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
    PUBLIC SECTION.
      METHODS foobar.
    PROTECTED SECTION.
      DATA mv_foo TYPE i.
  ENDCLASS.
  CLASS zcl_foo IMPLEMENTATION.
    METHOD foobar.
      me->mv_foo = 1.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("interface prefix, error", async () => {
    const abap = `INTERFACE lif_foo.
    TYPES: foo TYPE i.
    TYPES boo TYPE lif_foo=>foo.
  ENDINTERFACE.`;
    const issues = await run(abap);
    expect(issues).to.equal(1);
  });

  it("interface prefix, ok", async () => {
    const abap = `INTERFACE lif_foo.
    TYPES: foo TYPE i.
    TYPES boo TYPE foo.
  ENDINTERFACE.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("interface prefix, ok", async () => {
    const abap = `INTERFACE lif_foo.
    TYPES: foo TYPE i.
    TYPES boo TYPE foo.
  ENDINTERFACE.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("interface prefix, ok", async () => {
    const abap = `
INTERFACE lif_bar.
  TYPES boo TYPE i.
ENDINTERFACE.
INTERFACE lif_foo.
  TYPES boo TYPE lif_bar=>boo.
ENDINTERFACE.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("member shadowed by method parameter, prefix required, issue #3755", async () => {
    const abap = `CLASS zcl_tests DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS init
      IMPORTING
        test TYPE i.
  PRIVATE SECTION.
    CLASS-DATA test TYPE i.
ENDCLASS.

CLASS zcl_tests IMPLEMENTATION.
  METHOD init.
    zcl_tests=>test = test.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("member shadowed by method parameter, LIKE reference, issue #3707", async () => {
    const abap = `CLASS zcl_tests DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run
      IMPORTING
        v1 TYPE string.
    CLASS-DATA v1 TYPE string.
ENDCLASS.

CLASS zcl_tests IMPLEMENTATION.
  METHOD run.
    DATA: BEGIN OF ls_split,
            v1 LIKE zcl_tests=>v1,
          END OF ls_split.
    ls_split-v1 = v1.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("member shadowed by local DATA, prefix required", async () => {
    const abap = `CLASS zcl_tests DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS init.
    CLASS-DATA test TYPE i.
ENDCLASS.

CLASS zcl_tests IMPLEMENTATION.
  METHOD init.
    DATA test TYPE i.
    test = 1.
    zcl_tests=>test = test.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("member shadowed by inline DATA, prefix required", async () => {
    const abap = `CLASS zcl_tests DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS init.
    CLASS-DATA test TYPE i.
ENDCLASS.

CLASS zcl_tests IMPLEMENTATION.
  METHOD init.
    DATA(test) = 1.
    zcl_tests=>test = test.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("parameter with different name, prefix still reported", async () => {
    const abap = `CLASS zcl_tests DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS init
      IMPORTING
        foo TYPE i.
  PRIVATE SECTION.
    CLASS-DATA test TYPE i.
ENDCLASS.

CLASS zcl_tests IMPLEMENTATION.
  METHOD init.
    zcl_tests=>test = foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(1);
  });

  it("first reference shadowed, second not, second is reported", async () => {
    const abap = `CLASS zcl_tests DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS init
      IMPORTING
        test TYPE i.
  PRIVATE SECTION.
    CLASS-DATA test TYPE i.
    CLASS-DATA other TYPE i.
ENDCLASS.

CLASS zcl_tests IMPLEMENTATION.
  METHOD init.
    zcl_tests=>test = zcl_tests=>other.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(1);
  });

  it("me-> on an attribute, method call without me-> in the same statement, issue #2033", async () => {
    const abap = `CLASS lcl_test DEFINITION.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        val TYPE i.
  PRIVATE SECTION.
    DATA val TYPE i.
    METHODS test
      RETURNING
        VALUE(result) TYPE i.
ENDCLASS.

CLASS lcl_test IMPLEMENTATION.
  METHOD constructor.
    me->val = val.
    me->val = 1.
    me->val = test( ).
  ENDMETHOD.

  METHOD test.
    result = 1.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(0);
  });

  it("me-> on an attribute and on a method call in the same statement, the method call is reported", async () => {
    const abap = `CLASS lcl_test DEFINITION.
  PUBLIC SECTION.
    METHODS run.
  PRIVATE SECTION.
    DATA val TYPE i.
    METHODS test
      RETURNING
        VALUE(result) TYPE i.
ENDCLASS.

CLASS lcl_test IMPLEMENTATION.
  METHOD run.
    me->val = me->test( ).
  ENDMETHOD.

  METHOD test.
    result = 1.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
    await reg.parseAsync();
    const issues = new PrefixIsCurrentClass().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getStart().getCol()).to.equal(15);
  });

  it("me-> reference instance method in a method call parameter", async () => {
    const abap = `CLASS lcl_test DEFINITION.
  PUBLIC SECTION.
    METHODS run.
  PRIVATE SECTION.
    METHODS test
      IMPORTING
        val TYPE i OPTIONAL
      RETURNING
        VALUE(result) TYPE i.
ENDCLASS.

CLASS lcl_test IMPLEMENTATION.
  METHOD run.
    test( me->test( ) ).
  ENDMETHOD.

  METHOD test.
    result = 1.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await run(abap);
    expect(issues).to.equal(1);
  });

});


describe("prefix is current class, meReferenceAllowedTests", () => {

  const config = new PrefixIsCurrentClassConf();
  config.omitMeInstanceCalls = false;

  it("me-> reference instance method", async () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
    PUBLIC SECTION.
      METHODS foobar.
      METHODS moobar.
    PROTECTED SECTION.
      DATA mv_foo TYPE i.
  ENDCLASS.
  CLASS zcl_foo IMPLEMENTATION.
    METHOD foobar.
      me->moobar( ).
    ENDMETHOD.

    METHOD moobar.
      WRITE: '1'.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await run(abap, config);
    expect(issues).to.equal(0);
  });

  it("me-> reference instance attribute", async () => {
    const abap = `CLASS zcl_foo DEFINITION PUBLIC.
    PUBLIC SECTION.
      METHODS foobar.
    PROTECTED SECTION.
      DATA mv_foo TYPE i.
  ENDCLASS.
  CLASS zcl_foo IMPLEMENTATION.
    METHOD foobar.
      me->mv_foo = 1.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = await run(abap, config);
    expect(issues).to.equal(0);
  });

});

describe("prefix is current class, keepStaticCallsInInstanceMethods", () => {
  const config = new PrefixIsCurrentClassConf();
  config.keepStaticCallsInInstanceMethods = true;

  const abap = `CLASS lcl_test DEFINITION.
    PUBLIC SECTION.
      METHODS run.
      CLASS-METHODS helper IMPORTING num TYPE i OPTIONAL RETURNING VALUE(result) TYPE i.
      CONSTANTS value TYPE i VALUE 1.
  ENDCLASS.
  CLASS lcl_test IMPLEMENTATION.
    METHOD run.
      lcl_test=>helper( ).
      CALL METHOD lcl_test=>helper.
      DATA(result) = lcl_test=>helper( ).
    ENDMETHOD.
    METHOD helper.
      lcl_test=>helper( ).
    ENDMETHOD.
  ENDCLASS.`;

  it("keeps qualified calls only inside instance methods", async () => {
    expect(await run(abap, config)).to.equal(1);
    expect(await run(abap)).to.equal(4);
  });

  it("still checks constants passed to a qualified call", async () => {
    expect(await run(abap.replace("helper( ).", "helper( lcl_test=>value )."), config)).to.equal(2);
  });
});
