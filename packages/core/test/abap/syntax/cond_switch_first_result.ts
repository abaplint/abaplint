import {expect} from "chai";
import {runProgram} from "./syntax";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";

const declarations = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS typed IMPORTING p TYPE i.
    CLASS-METHODS generic IMPORTING p TYPE any.
    CLASS-METHODS m RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD typed.
  ENDMETHOD.
  METHOD generic.
  ENDMETHOD.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

DATA x TYPE i.
DATA s TYPE string.
DATA t TYPE string_table.
DATA h TYPE x LENGTH 2.

START-OF-SELECTION.
`;

describe("syntax.ts, COND # and SWITCH # without a type from the context take the type of the first result", () => {
  const invalid: {code: string, keyword: string}[] = [
    {code: "s = |{ COND #( WHEN x = 2 THEN strlen( `a` ) ELSE 5 ) }|.", keyword: "COND"},
    {code: "x = COND #( WHEN x = 2 THEN strlen( `a` ) ELSE 5 ) + 1.", keyword: "COND"},
    {code: "x = 1 + COND #( WHEN x = 2 THEN strlen( `a` ) ELSE 5 ).", keyword: "COND"},
    {code: "x = SWITCH #( COND #( WHEN x = 2 THEN strlen( `a` ) ELSE 5 ) WHEN 5 THEN 1 ).", keyword: "COND"},
    {code: "DATA(v) = COND #( WHEN x = 2 THEN strlen( `a` ) ELSE 5 ).", keyword: "COND"},
    {code: "DATA(v) = COND #( WHEN x = 2 THEN lines( t ) ELSE 5 ).", keyword: "COND"},
    {code: "DATA(v) = COND #( WHEN x = 2 THEN abs( x ) ELSE 5 ).", keyword: "COND"},
    {code: "DATA(v) = COND #( WHEN x = 2 THEN x + 1 ELSE 5 ).", keyword: "COND"},
    {code: "DATA(v) = COND #( WHEN x = 2 THEN - x ELSE 5 ).", keyword: "COND"},
    {code: "DATA(v) = COND #( WHEN x = 2 THEN ( x ) ELSE 5 ).", keyword: "COND"},
    {code: "DATA(v) = SWITCH #( x WHEN 1 THEN strlen( `a` ) ELSE 5 ).", keyword: "SWITCH"},
    {code: "lcl=>generic( COND #( WHEN x = 2 THEN x + 1 ELSE 5 ) ).", keyword: "COND"},
    {code: "IF x = COND #( WHEN x = 2 THEN x + 1 ELSE 5 ). ENDIF.", keyword: "COND"},
    {code: "DATA(v) = COND #( WHEN x = 2 THEN x + 1 BIT-OR h ).", keyword: "COND"},
  ];

  for (const t of invalid) {
    it(`${t.code} is an error`, () => {
      const issues = runProgram(declarations + t.code);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal(
        [`No type can be derived for "${t.keyword} #", its first result is calculated`]);
    });
  }

  const valid = [
    "s = |{ COND #( WHEN x = 2 THEN 'ab' ELSE 'cdefg' ) }|.",
    "x = COND #( WHEN x = 2 THEN x ELSE 5 ) + 1.",
    "x = SWITCH #( COND #( WHEN x = 2 THEN x ELSE 5 ) WHEN 5 THEN 1 ).",
    "x = SWITCH #( x WHEN 1 THEN strlen( `a` ) ELSE 5 ).",
    "DATA(v) = COND #( WHEN x = 2 THEN x ELSE strlen( s ) + 1 ).",
    "DATA(v) = COND #( WHEN x = 2 THEN to_upper( s ) ELSE `a` ).",
    "DATA(v) = COND #( WHEN x = 2 THEN |a| ELSE `a` ).",
    "DATA(v) = COND #( WHEN x = 2 THEN s && s ELSE `a` ).",
    "DATA(v) = COND #( WHEN x = 2 THEN xsdbool( x = 1 ) ELSE ' ' ).",
    "DATA(v) = COND #( WHEN x = 2 THEN lcl=>m( ) ELSE 5 ).",
    "DATA(v) = COND #( WHEN x = 2 THEN CONV i( 1 ) ELSE 5 ).",
    "lcl=>typed( COND #( WHEN x = 2 THEN x + 1 ELSE 5 ) ).",
    "DATA(v) = COND #( WHEN x = 2 THEN h BIT-OR h ).",
    "DATA(v) = SWITCH #( x WHEN 1 THEN h BIT-AND h BIT-XOR h ).",
  ];

  for (const code of valid) {
    it(`${code} is fine`, () => {
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }

  // the types inferred for each "#" of the statement
  const inferred = [
    {code: "s = |{ COND #( WHEN x = 2 THEN 'ab' ELSE 'cdefg' ) }|.", types: ["c LENGTH 2"]},
    {code: "s = COND #( WHEN x = 2 THEN 'ab' ELSE 'cdefg' ) && 'a'.", types: ["c LENGTH 2"]},
    {code: "x = SWITCH #( COND #( WHEN x = 2 THEN 'ab' ELSE 'cdefg' ) WHEN 'ab' THEN 1 ).", types: ["c LENGTH 2", "i"]},
  ];
  for (const t of inferred) {
    it(`${t.code}, # is ${t.types.join(", ")}`, () => {
      const filename = "zfoobar.prog.abap";
      const reg = new Registry().addFile(new MemoryFile(filename, declarations + t.code)).parse();
      const scope = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti.lookupPosition(new Position(1, 1), filename);
      const found = (scope?.getData().references || []).filter(r => r.referenceType === ReferenceType.InferredType);
      expect(found.map(r => (r.resolved as TypedIdentifier).getType().toABAP()).sort()).to.deep.equal(t.types);
    });
  }
});
