import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {UnknownTypes} from "../../../src/rules";

describe("syntax.ts, constants and types of an interface included in the implemented interface", () => {
  const abap = (options: {definition?: string, method?: string, subclass?: string, form?: string}) => `
INTERFACE lif_a.
  TYPES ty TYPE c LENGTH 3.
  TYPES: BEGIN OF st,
           f TYPE i,
         END OF st.
  TYPES: BEGIN OF ENUM en,
           e1,
           e2,
         END OF ENUM en.
  CONSTANTS k TYPE i VALUE 2.
  CONSTANTS: BEGIN OF sc,
               f TYPE i VALUE 3,
             END OF sc.
  CLASS-DATA s TYPE i.
  DATA v TYPE i.
ENDINTERFACE.
INTERFACE lif_b.
  INTERFACES lif_a.
ENDINTERFACE.
INTERFACE lif_c.
  INTERFACES lif_b.
ENDINTERFACE.
INTERFACE lif_other.
  TYPES ty TYPE i.
  CONSTANTS k TYPE i VALUE 1.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_c.
    METHODS run.
    ${options.definition || ""}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA int TYPE i.
    ${options.method || ""}
  ENDMETHOD.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    METHODS sub.
    ${options.subclass || ""}
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD sub.
    DATA int TYPE i.
    ${options.method || ""}
  ENDMETHOD.
ENDCLASS.
FORM foo.
  DATA int TYPE i.
  DATA ref TYPE REF TO lcl.
  DATA sub TYPE REF TO lsub.
  DATA iref TYPE REF TO lif_c.
  ${options.form || ""}
ENDFORM.`;

  // check_syntax does not report a type that is not found, unknown_types does
  function unknownTypes(code: string): string[] {
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
    const rule = new UnknownTypes().initialize(reg);
    return [...reg.getObjects()].flatMap(o => [...rule.run(o)]).map(i => i.getMessage());
  }

  function messages(code: string): string[] {
    return [...runProgram(code).map(i => i.getMessage()), ...unknownTypes(code)];
  }

  // everywhere, "lcl" can be used in its own methods, in a subclass and outside of classes
  const valid = [
    `int = lcl=>lif_a~k.`,
    `int = lcl=>lif_a~sc-f.`,
    `CASE int. WHEN lcl=>lif_a~k. ENDCASE.`,
    `DATA x TYPE lcl=>lif_a~ty.`,
    `DATA x TYPE lcl=>lif_a~st. x-f = 1.`,
    `DATA x TYPE lcl=>lif_a~st-f.`,
    `DATA x TYPE STANDARD TABLE OF lcl=>lif_a~ty WITH EMPTY KEY.`,
    `DATA x TYPE REF TO lcl=>lif_a~ty.`,
    `FIELD-SYMBOLS <x> TYPE lcl=>lif_a~ty.`,
    `DATA x LIKE lcl=>lif_a~k.`,
    `DATA x TYPE c LENGTH lcl=>lif_a~k.`,
    `CONSTANTS x TYPE i VALUE lcl=>lif_a~k.`,
    `CONSTANTS x TYPE i VALUE lcl=>lif_a~sc-f.`,
    `DATA x TYPE lcl=>lif_a~en. x = lcl=>lif_a~e1.`,
    `DATA(x) = CONV lcl=>lif_a~ty( int ).`,
    `DATA(x) = VALUE lcl=>lif_a~st( f = 1 ).`,
    `int = lcl=>lif_a~s.`,
  ];
  for (const code of valid) {
    it("valid, in a method and a form: " + code, () => {
      expect(messages(abap({method: code, form: code}))).to.deep.equal([]);
    });
  }

  const validForm = [
    `int = ref->lif_a~k.`,
    `int = ref->lif_a~sc-f.`,
    `int = NEW lcl( )->lif_a~k.`,
    `int = sub->lif_a~k.`,
    `int = lsub=>lif_a~k.`,
    `int = iref->lif_a~k.`,
    `int = lif_c=>lif_a~k.`,
    `DATA x LIKE ref->lif_a~k.`,
    `DATA x TYPE ref->lif_a~ty.`,
    `DATA x TYPE lsub=>lif_a~ty.`,
    `DATA x TYPE lif_c=>lif_a~ty.`,
    `CONSTANTS x TYPE i VALUE lif_c=>lif_a~k.`,
  ];
  for (const code of validForm) {
    it("valid, in a form: " + code, () => {
      expect(messages(abap({form: code}))).to.deep.equal([]);
    });
  }

  const validMethod = [
    `int = me->lif_a~k.`,
    `int = me->lif_a~sc-f.`,
    `DATA x TYPE me->lif_a~ty.`,
  ];
  for (const code of validMethod) {
    it("valid, in a method: " + code, () => {
      expect(messages(abap({method: code}))).to.deep.equal([]);
    });
  }

  const validDefinition = [
    `DATA x TYPE lcl=>lif_a~ty.`,
    `DATA x LIKE lcl=>lif_a~k.`,
    `DATA x TYPE c LENGTH lcl=>lif_a~k.`,
    `CONSTANTS x TYPE i VALUE lcl=>lif_a~k.`,
  ];
  for (const code of validDefinition) {
    it("valid, in the definition of the class: " + code, () => {
      expect(messages(abap({definition: code}))).to.deep.equal([]);
    });
    it("valid, in the definition of a subclass: " + code, () => {
      expect(messages(abap({subclass: code}))).to.deep.equal([]);
    });
  }

  const invalid = [
    {code: `lcl=>lif_a~k = 1.`, message: `"lif_a~k" cannot be modified, it is readonly`},
    {code: `ref->lif_a~k = 1.`, message: `"lif_a~k" cannot be modified, it is readonly`},
    {code: `int = lcl=>lif_other~k.`, message: `Attribute or constant "lif_other~k" not found in "lcl"`},
    {code: `int = ref->lif_other~k.`, message: `Attribute or constant "lif_other~k" not found in "lcl"`},
    {code: `int = lif_c=>lif_other~k.`, message: `Attribute or constant "lif_other~k" not found in "lif_c"`},
    {code: `int = lcl=>lif_a~nope.`, message: `Attribute or constant "lif_a~nope" not found in "lcl"`},
    {code: `int = lcl=>lif_b~k.`, message: `Attribute or constant "lif_b~k" not found in "lcl"`},
    {code: `int = lcl=>k.`, message: `Attribute or constant "k" not found in "lcl"`},
  ];
  for (const {code, message} of invalid) {
    it("not valid: " + code, () => {
      expect(runProgram(abap({form: code})).map(i => i.getMessage())).to.deep.equal([message]);
    });
  }

  for (const code of [
    `DATA x TYPE lcl=>lif_other~ty.`,
    `DATA x TYPE lcl=>lif_a~nope.`,
    `DATA x TYPE lcl=>lif_b~ty.`,
    `DATA x TYPE lcl=>ty.`,
  ]) {
    it("not valid, unknown type: " + code, () => {
      expect(unknownTypes(abap({form: code})).length).to.equal(1);
    });
  }

  it("the type is the one of the interface", () => {
    const issues = runProgram(abap({form: `DATA x TYPE lcl=>lif_a~st.\n  x-nope = 1.`}));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("nope");
  });
});
