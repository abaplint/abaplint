import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ABAPObject} from "../../../src/objects/_abap_object";

const header = `REPORT zfoo.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA v TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
TYPES: BEGIN OF ty_row,
         n TYPE i,
         k TYPE c LENGTH 4,
         o TYPE REF TO lcl,
         BEGIN OF s,
           a TYPE i,
         END OF s,
         BEGIN OF into,
           a TYPE i,
         END OF into,
         reference TYPE i,
         index TYPE i,
       END OF ty_row.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA h TYPE STANDARD TABLE OF ty_row WITH HEADER LINE.
DATA w TYPE ty_row.
DATA r TYPE REF TO ty_row.
DATA int TYPE i.
FIELD-SYMBOLS <f> TYPE ty_row.
START-OF-SELECTION.
`;

// also the messages of statements that do not parse
function run(code: string): {messages: string[], written: string[]} {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", header + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const result = new SyntaxLogic(reg, obj).run();

  const written: string[] = [];
  const collect = (node: ISpaghettiScopeNode): void => {
    for (const r of node.getData().references) {
      if (r.referenceType === ReferenceType.DataWriteReference) {
        written.push(r.position.getName().toLowerCase());
      }
    }
    node.getChildren().forEach(collect);
  };
  collect(result.spaghetti.getTop());

  const unknown = reg.findIssues().filter(i => i.getKey() === "parser_error").map(() => "parser_error");
  return {messages: unknown.concat(result.issues.map(i => i.getMessage())), written};
}

describe("Syntax - READ TABLE, the result behind the components of COMPARING", () => {

  const valid = [
    "INDEX 1 COMPARING n INTO w",
    "WITH KEY n = 1 COMPARING n k INTO w",
    "COMPARING n k WITH KEY n = 1 INTO w",
    "INDEX 1 COMPARING ALL FIELDS INTO w",
    "INDEX 1 COMPARING k+1(2) s-a INTO w",
    "INDEX 1 COMPARING o->v INTO w",
    "INDEX 1 COMPARING n o->v k INTO w",
    "INDEX 1 COMPARING ('N') INTO w",
    "INDEX 1 COMPARING n INTO w TRANSPORTING k",
    "INDEX 1 COMPARING n TRANSPORTING k INTO w",
    "INDEX 1 COMPARING n TRANSPORTING ALL FIELDS INTO w",
    "INDEX 1 COMPARING n TRANSPORTING NO FIELDS INTO w",
    // components named like an addition
    "INDEX 1 COMPARING into-a INTO w",
    "INDEX 1 COMPARING !into INTO w",
    // REFERENCE directly in front of INTO is the addition
    "INDEX 1 COMPARING n reference index INTO w",
    "INDEX 1 INTO w COMPARING n reference index",
  ];
  for (const table of ["t", "h"]) {
    for (const additions of valid) {
      const statement = `READ TABLE ${table} ${additions}.`;
      it(statement, () => {
        const {messages, written} = run(statement);
        expect(messages).to.deep.equal([]);
        expect(written).to.deep.equal(["w"]);
      });
    }
  }

  for (const table of ["t", "h"]) {
    it(table + ", inline declaration, has the type of the row", () => {
      expect(run(`READ TABLE ${table} INDEX 1 COMPARING n k INTO DATA(x).\nx-s-a = x-n.`).messages).to.deep.equal([]);
      expect(run(`READ TABLE ${table} INDEX 1 COMPARING n k INTO DATA(x).\nx-nope = 1.`).messages)
        .to.deep.equal([`Component "nope" not found in structure`]);
    });

    it(table + ", type of the work area does not fit", () => {
      expect(run(`READ TABLE ${table} INDEX 1 COMPARING n INTO int.`).messages).to.deep.equal(["Incompatible types"]);
    });
  }

  it("header line, without INTO", () => {
    expect(run("READ TABLE h INDEX 1 COMPARING n k.").messages).to.deep.equal([]);
  });

  const invalid = [
    {additions: "INTO w COMPARING into", message: "parser_error"},
    {additions: "INTO w COMPARING n into k", message: "parser_error"},
    {additions: "INTO w COMPARING n assigning", message: "parser_error"},
    {additions: "COMPARING into INTO w", message: "parser_error"},
    {additions: "COMPARING INTO w", message: "parser_error"},
    {additions: "COMPARING n INTO w INTO w", message: "parser_error"},
    {additions: "COMPARING n INTO w COMPARING k", message: "parser_error"},
    {additions: "COMPARING n INTO CORRESPONDING FIELDS OF w", message: "parser_error"},
    {additions: "COMPARING n ASSIGNING <f>", message: "READ TABLE, COMPARING cannot be used with ASSIGNING"},
    {additions: "COMPARING n ASSIGNING FIELD-SYMBOL(<x>)", message: "READ TABLE, COMPARING cannot be used with ASSIGNING"},
    {additions: "ASSIGNING <f> COMPARING ALL FIELDS", message: "READ TABLE, COMPARING cannot be used with ASSIGNING"},
    {additions: "COMPARING n REFERENCE INTO r", message: "READ TABLE, COMPARING cannot be used with REFERENCE INTO"},
    {additions: "COMPARING n REFERENCE INTO DATA(x)", message: "READ TABLE, COMPARING cannot be used with REFERENCE INTO"},
    {additions: "REFERENCE INTO r COMPARING ('N')", message: "READ TABLE, COMPARING cannot be used with REFERENCE INTO"},
  ];
  for (const table of ["t", "h"]) {
    for (const {additions, message} of invalid) {
      const statement = `READ TABLE ${table} INDEX 1 ${additions}.`;
      it(statement + " error", () => {
        expect(run(statement).messages).to.deep.equal([message]);
      });
    }
  }

});
