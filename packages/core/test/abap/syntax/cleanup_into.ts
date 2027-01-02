import {expect} from "chai";
import {Issue} from "../../../src/issue";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {runProgram} from "./_syntax_utils";

const classes = `
INTERFACE if_message.
ENDINTERFACE.
CLASS cx_root DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_message.
    METHODS get_text RETURNING VALUE(result) TYPE string.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
  METHOD get_text.
  ENDMETHOD.
ENDCLASS.
CLASS cx_static_check DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.`;

const declarations = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA a TYPE REF TO cx_root.
    DATA ro TYPE REF TO cx_root READ-ONLY.
    DATA n TYPE i.
    CLASS-DATA s TYPE REF TO cx_root.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA root TYPE REF TO cx_root.
  DATA sub TYPE REF TO cx_static_check.
  DATA obj TYPE REF TO object.
  DATA intf TYPE REF TO if_message.
  DATA o TYPE REF TO lcl.
  DATA i TYPE i.
  DATA str TYPE string.
  DATA dref TYPE REF TO data.
  DATA ref LIKE REF TO root.
  DATA: BEGIN OF st,
          r TYPE REF TO cx_root,
          n TYPE i,
        END OF st.
  DATA tab TYPE STANDARD TABLE OF REF TO cx_root WITH EMPTY KEY.
  DATA head TYPE STANDARD TABLE OF REF TO cx_root WITH HEADER LINE.
  FIELD-SYMBOLS <r> TYPE REF TO cx_root.
  FIELD-SYMBOLS <sub> TYPE REF TO cx_static_check.
  FIELD-SYMBOLS <any> TYPE any.
  FIELD-SYMBOLS <data> TYPE data.
  FIELD-SYMBOLS <simple> TYPE simple.
  FIELD-SYMBOLS <st> LIKE st.
  CONSTANTS co TYPE REF TO cx_root VALUE IS INITIAL.`;

function block(cleanup: string, inside = "", behind = ""): string {
  return `
  TRY.
      i = 1.
    ${cleanup}.
      ${inside}
  ENDTRY.
  ${behind}`;
}

function run(cleanup: string, inside = "", behind = ""): Issue[] {
  return runProgram(classes + declarations + block(cleanup, inside, behind));
}

function messages(issues: Issue[]): string[] {
  return issues.map(i => i.getMessage());
}

describe("syntax.ts, CLEANUP INTO", () => {

  for (const target of ["root", "st-r", "ref->*", "dref->*", "head", "<r>", "<any>", "<data>", "<st>-r", "o->a", "lcl=>s"]) {
    it(`ok, ${target}`, () => {
      expect(messages(run(`CLEANUP INTO ${target}`))).to.deep.equal([]);
    });
  }

  it("ok, without a target", () => {
    expect(messages(run("CLEANUP"))).to.deep.equal([]);
  });

  for (const target of ["sub", "obj", "intf", "o", "i", "str", "dref", "ref", "st", "st-n", "tab", "head[]", "<sub>", "<simple>",
    "o->n", "sy-subrc"]) {
    it(`error, ${target} is not of type REF TO CX_ROOT`, () => {
      expect(messages(run(`CLEANUP INTO ${target}`)))
        .to.deep.equal([`CLEANUP INTO, "${target}" must be of type REF TO CX_ROOT`]);
    });
  }

  for (const target of ["tab[ 1 ]", "NEW lcl( )->a", "CAST lcl( obj )->a", "FIELD-SYMBOL(<new>)"]) {
    it(`error, ${target} is no variable`, () => {
      expect(messages(run(`CLEANUP INTO ${target}`)))
        .to.deep.equal([`CLEANUP INTO, "${target}" is not possible as the target`]);
    });
  }

  for (const target of ["nope", "<nope>", "st-nope", "o->nope", "co", "o->ro"]) {
    it(`error, ${target}, unknown or not writable`, () => {
      const issues = messages(run(`CLEANUP INTO ${target}`));
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.not.contain("CLEANUP INTO");
    });
  }

  for (const inline of ["DATA", "FINAL"]) {
    it(`ok, ${inline}( ) is known in the block and behind it`, () => {
      const use = "str = yy->get_text( ). root = yy. obj = yy.";
      expect(messages(run(`CLEANUP INTO ${inline}(yy)`, use, use))).to.deep.equal([]);
    });
  }

  it("error, DATA( ) has the type REF TO CX_ROOT, not one of a subclass", () => {
    expect(run("CLEANUP INTO DATA(yy)", "sub = yy.").length).to.equal(1);
    expect(run("CLEANUP INTO DATA(yy)", "yy->nope( ).").length).to.equal(1);
  });

  it("ok, the variable of DATA( ) is a target of the next CLEANUP and CATCH", () => {
    const next = "TRY. i = 1. CATCH cx_root INTO yy. ENDTRY. TRY. i = 1. CLEANUP INTO yy. ENDTRY.";
    expect(messages(run("CLEANUP INTO DATA(yy)", "CLEAR yy.", next))).to.deep.equal([]);
  });

  it("error, FINAL( ) cannot be changed", () => {
    expect(messages(run("CLEANUP INTO FINAL(yy)", "CLEAR yy."))).to.deep.equal([`"yy" cannot be modified, it is readonly`]);
  });

  it("error, DATA( ) of a name that exists", () => {
    expect(run("CLEANUP INTO DATA(root)").length).to.equal(1);
  });

  it("DATA( ), 30 characters are possible, 31 are not", () => {
    expect(messages(run(`CLEANUP INTO DATA(${"a".repeat(30)})`))).to.deep.equal([]);
    expect(run(`CLEANUP INTO DATA(${"a".repeat(31)})`).length).to.equal(1);
  });

  it("ok, CX_ROOT is not known", () => {
    const abap = `
  DATA i TYPE i.
  DATA root TYPE REF TO cx_root.
  DATA str TYPE string.
  ${block("CLEANUP INTO root", "str = root->get_text( ).")}
  ${block("CLEANUP INTO DATA(yy)", "str = yy->get_text( ).", "root = yy.")}`;
    expect(messages(runProgram(abap))).to.deep.equal([]);
  });

  it("ok, a void type", () => {
    expect(messages(runProgram(`
  DATA i TYPE i.
  DATA st TYPE void_structure.
  ${block("CLEANUP INTO st-field")}`))).to.deep.equal([]);
  });

  it("ok, parameters TYPE any and passed by value, error for one passed by reference", () => {
    const method = (target: string) => messages(runProgram(`${classes}
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING VALUE(val) TYPE REF TO cx_root ref TYPE REF TO cx_root CHANGING any TYPE any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    DATA i TYPE i.
    ${block(`CLEANUP INTO ${target}`)}
  ENDMETHOD.
ENDCLASS.`));
    expect(method("val")).to.deep.equal([]);
    expect(method("any")).to.deep.equal([]);
    expect(method("ref")).to.deep.equal([`"ref" cannot be modified, it is readonly`]);
  });

  it("the target has a write reference", () => {
    const file = new MemoryFile("zfoobar.prog.abap",
                                classes + declarations + block("CLEANUP INTO root") + block("CLEANUP INTO DATA(yy)"));
    const reg = new Registry().addFile(file).parse();
    const {spaghetti} = new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run();
    const written: string[] = [];
    const collect = (node: ISpaghettiScopeNode) => {
      for (const r of node.getData().references) {
        if (r.referenceType === ReferenceType.DataWriteReference) {
          written.push(r.position.getName());
        }
      }
      node.getChildren().forEach(collect);
    };
    collect(spaghetti.getTop());
    expect(written).to.include("root");
    expect(written).to.include("yy");
  });
});
