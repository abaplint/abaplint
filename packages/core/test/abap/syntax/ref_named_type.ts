import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";

const program = (statement: string, method = ""): string => `
TYPES ty_c3 TYPE c LENGTH 3.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES ty_int TYPE i.
TYPES ty_n4 TYPE n LENGTH 4.
TYPES ty_p5 TYPE p LENGTH 5 DECIMALS 2.
TYPES ty_p6 TYPE p LENGTH 6 DECIMALS 2.
TYPES: BEGIN OF ty_row,
         a TYPE i,
         b TYPE ty_c4,
       END OF ty_row.
TYPES: BEGIN OF ty_other,
         x TYPE i,
         y TYPE ty_c4,
       END OF ty_other.
TYPES: BEGIN OF ty_refs,
         r TYPE REF TO i,
         d TYPE REF TO data,
         n TYPE i,
       END OF ty_refs.
TYPES ty_ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES ty_no_key TYPE STANDARD TABLE OF i.
TYPES ty_any_ints TYPE ANY TABLE OF i.
TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
TYPES ty_int_ref TYPE REF TO i.
TYPES ty_data_ref TYPE REF TO data.
TYPES ty_int_refs TYPE STANDARD TABLE OF REF TO i WITH EMPTY KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE i.
    DATA attr TYPE i.
    METHODS constructor IMPORTING ref TYPE REF TO i OPTIONAL.
    CLASS-EVENTS event EXPORTING VALUE(ref) TYPE REF TO i.
    CLASS-METHODS int_ref IMPORTING ref TYPE REF TO i.
    CLASS-METHODS data_ref IMPORTING ref TYPE REF TO data.
    CLASS-METHODS any IMPORTING val TYPE any.
    CLASS-METHODS int IMPORTING val TYPE i.
    CLASS-METHODS result IMPORTING any TYPE any tab TYPE ANY TABLE c TYPE c str TYPE csequence num TYPE numeric
      RETURNING VALUE(ref) TYPE REF TO i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD int_ref.
  ENDMETHOD.
  METHOD data_ref.
  ENDMETHOD.
  METHOD any.
  ENDMETHOD.
  METHOD int.
  ENDMETHOD.
  METHOD result.
    DATA int TYPE i.
    DATA c4 TYPE ty_c4.
    DATA dref TYPE REF TO data.
    ${method}
  ENDMETHOD.
ENDCLASS.
CONSTANTS co TYPE i VALUE 1.
DATA int TYPE i.
DATA int8 TYPE int8.
DATA c4 TYPE ty_c4.
DATA n4 TYPE ty_n4.
DATA p5 TYPE ty_p5.
DATA str TYPE string.
DATA row TYPE ty_row.
DATA refs TYPE ty_refs.
DATA refs_tab TYPE STANDARD TABLE OF ty_refs WITH EMPTY KEY.
DATA ints TYPE ty_ints.
DATA rows TYPE ty_rows.
DATA header TYPE ty_ints WITH HEADER LINE.
DATA obj TYPE REF TO lcl.
DATA iref TYPE REF TO i.
DATA iref2 TYPE REF TO i.
DATA dref TYPE REF TO data.
DATA sref TYPE REF TO string.
DATA row_ref TYPE REF TO ty_row.
DATA ints_ref TYPE REF TO ty_ints.
DATA ref_ref TYPE REF TO ty_int_ref.
DATA c4_ref TYPE REF TO ty_c4.
DATA irefs TYPE ty_int_refs.
DATA drefs TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA sorted_refs TYPE SORTED TABLE OF REF TO i WITH UNIQUE KEY table_line.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <int> TYPE i.
FIELD-SYMBOLS <tab> TYPE ANY TABLE.
FIELD-SYMBOLS <c> TYPE c.
START-OF-SELECTION.
  ${statement}`;

// check_syntax reports nothing for a statement that is not parsed
function unparsed(abap: string): string {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const files = (reg.getFirstObject() as ABAPObject).getABAPFiles();
  return files.flatMap(f => f.getStatements()).filter(s => s.get() instanceof Unknown).map(s => s.concatTokens()).join("; ");
}

describe("syntax.ts, REF with a type name is a reference to that type", () => {
  const ok = [
    "iref = REF i( int ).",
    "dref = REF i( int ).",
    "<any> = REF i( int ).",
    "<data> = REF i( int ).",
    "iref = REF ty_int( int ).",
    "iref = ( REF i( int ) ).",
    "dref = iref2 = iref = REF i( int ).",
    "iref ?= REF data( int ).",
    "dref = REF data( int ).",
    "<any> = REF data( int ).",
    "refs-d = REF i( int ).",
    "DATA(new) = REF i( int ). iref = new. int = new->*.",
    "DATA(new) = REF data( int ). dref = new. WRITE new->*.",
    // types
    "c4_ref = REF ty_c4( c4 ).",
    "sref = REF string( str ).",
    "row_ref = REF ty_row( row ).",
    "row_ref = REF ty_row( rows[ 1 ] ).",
    "ints_ref = REF ty_ints( ints ).",
    "ints_ref = REF ty_ints( ints[] ).",
    "ints_ref = REF ty_ints( header[] ).",
    "iref = REF i( header ).",
    "ref_ref = REF ty_int_ref( iref ).",
    "dref = REF ty_int_ref( iref ).",
    "dref = REF ty_data_ref( dref ).",
    "dref = REF ty_p5( p5 ).",
    "iref = REF lcl=>ty( int ).",
    "iref = REF ty_row-a( int ).",
    "iref = REF sy-index( sy-index ).",
    "dref = REF syst( sy ).",
    "dref = REF abap_bool( abap_true ).",
    "dref = REF d( sy-datum ).",
    "dref = REF voided( int ).",
    "iref = REF voided( int ).",
    // operands
    "iref = REF i( row-a ).",
    "iref = REF i( <int> ).",
    "iref = REF i( <any> ).",
    "iref = REF i( iref2->* ).",
    "iref = REF i( dref->* ).",
    "iref = REF i( obj->attr ).",
    "iref = REF i( co ).",
    "iref = REF i( 1 ).",
    "dref = REF string( `abc` ).",
    "dref = REF ty_c3( 'abc' ).",
    "dref = REF ty_c4( c4+0(4) ).",
    "dref = REF ty_c3( c4(3) ).",
    "c4_ref = REF ty_c4( <c> ).",
    "ints_ref = REF ty_ints( <tab> ).",
    "iref = REF i( ints[ 1 ] ).",
    "iref = REF i( ints[ 1 ] OPTIONAL ).",
    "iref = REF i( ints[ 1 ] DEFAULT iref ).",
    "iref = REF i( ints[ 1 ] DEFAULT REF i( int ) ).",
    "iref = REF i( ints[ 1 ] DEFAULT REF #( int ) ).",
    "iref = REF #( ints[ 1 ] DEFAULT REF i( int ) ).",
    "dref = REF data( ints[ 1 ] DEFAULT dref ).",
    // operand positions
    "APPEND REF i( int ) TO irefs.",
    "APPEND REF i( int ) TO drefs.",
    "INSERT REF i( int ) INTO TABLE irefs.",
    "INSERT REF i( int ) INTO TABLE drefs.",
    "INSERT REF i( int ) INTO TABLE sorted_refs.",
    "INSERT REF i( int ) INTO irefs INDEX 1.",
    "MODIFY irefs FROM REF i( int ) INDEX 1.",
    "MODIFY TABLE irefs FROM REF i( int ).",
    "irefs = VALUE #( ( REF i( int ) ) ).",
    "drefs = VALUE #( ( REF i( int ) ) ).",
    "irefs = VALUE #( FOR n = 1 WHILE n < 3 ( REF i( int ) ) ).",
    "DATA(new) = VALUE ty_int_refs( ( REF i( int ) ) ).",
    "refs = VALUE #( r = REF i( int ) d = REF i( int ) ).",
    "refs_tab = VALUE #( ( r = REF i( int ) d = REF i( int ) ) ).",
    "iref = VALUE #( irefs[ 1 ] DEFAULT REF i( int ) ).",
    "iref = COND #( WHEN int = 1 THEN REF i( int ) ELSE REF i( int ) ).",
    "dref = COND #( WHEN int = 1 THEN REF i( int ) ELSE REF string( str ) ).",
    "iref = SWITCH #( int WHEN 1 THEN REF i( int ) ).",
    "DATA(new) = COND #( WHEN int = 1 THEN REF i( int ) ELSE REF i( int ) ). iref = new.",
    "iref = COND #( LET z = REF i( int ) IN WHEN int = 1 THEN z ).",
    "int = CONV i( LET z = REF i( int ) IN z->* ).",
    "iref = REDUCE #( INIT z = REF i( int ) FOR n = 1 WHILE n < 3 NEXT z = REF i( int ) ).",
    "iref = CAST #( REF i( int ) ).",
    "iref = CAST i( REF data( int ) ).",
    "dref = NEW ty_int_ref( REF i( int ) ).",
    "lcl=>int_ref( REF i( int ) ).",
    "lcl=>int_ref( ref = REF i( int ) ).",
    "lcl=>data_ref( REF i( int ) ).",
    "lcl=>any( REF i( int ) ).",
    "CALL METHOD lcl=>int_ref EXPORTING ref = REF i( int ).",
    "obj = NEW #( REF i( int ) ).",
    "CREATE OBJECT obj EXPORTING ref = REF i( int ).",
    "CALL FUNCTION 'FOO' EXPORTING ref = REF i( int ).",
    "IF iref = REF i( int ). ENDIF.",
    "IF REF i( int ) = dref. ENDIF.",
    "IF REF i( int ) IS BOUND. ENDIF.",
    "CASE iref. WHEN REF i( int ). ENDCASE.",
    "READ TABLE irefs WITH KEY table_line = REF i( int ) TRANSPORTING NO FIELDS.",
    "LOOP AT irefs INTO iref WHERE table_line = REF i( int ). ENDLOOP.",
  ];
  for (const statement of ok) {
    it("ok, " + statement, () => {
      expect(unparsed(program(statement))).to.equal("");
      const issues = runProgram(program(statement));
      expect(issues.map(i => i.getMessage()).join("; ")).to.equal("");
    });
  }

  const okMethod = [
    "ref = REF i( int ).",
    "RETURN REF i( int ).",
    "RAISE EVENT event EXPORTING ref = REF i( int ).",
    "ref = REF i( any ).",
    "dref = REF ty_ints( tab ).",
    "dref = REF ty_c4( c ).",
    "dref = REF string( str ).",
    "dref = REF ty_c4( str ).",
    "dref = REF i( num ).",
    "dref = REF data( tab ).",
  ];
  for (const statement of okMethod) {
    it("ok, in a method, " + statement, () => {
      expect(unparsed(program("", statement))).to.equal("");
      const issues = runProgram(program("", statement));
      expect(issues.map(i => i.getMessage()).join("; ")).to.equal("");
    });
  }

  const errors: [string, string][] = [
    // the target is no reference to the type
    ["int = REF i( int ).", "Incompatible types"],
    ["str = REF i( int ).", "Incompatible types"],
    ["row = REF i( int ).", "Incompatible types"],
    ["ints = REF i( int ).", "Incompatible types"],
    ["<int> = REF i( int ).", "Incompatible types"],
    ["obj = REF i( int ).", "Incompatible types"],
    ["refs-n = REF i( int ).", "Incompatible types"],
    ["sref = REF i( int ).", "does not fit the type"],
    ["int = iref = REF i( int ).", "Incompatible types"],
    ["int = REF voided( int ).", "Incompatible types"],
    ["APPEND REF i( int ) TO ints.", "Incompatible types"],
    ["INSERT REF i( int ) INTO TABLE ints.", "Types not compatible"],
    ["INSERT REF i( int ) INTO ints INDEX 1.", "Types not compatible"],
    ["lcl=>int( REF i( int ) ).", "Method parameter type not compatible"],
    ["lcl=>int_ref( REF string( str ) ).", "Method parameter type not compatible"],
    ["lcl=>int_ref( REF data( int ) ).", "Method parameter type not compatible"],
    // the operand does not have the type
    ["iref = REF i( c4 ).", "of REF i( )"],
    ["dref = REF i( c4 ).", "of REF i( )"],
    ["dref = REF string( c4 ).", "of REF string( )"],
    ["DATA(new) = REF string( c4 ).", "of REF string( )"],
    ["dref = REF i( int8 ).", "of REF i( )"],
    ["dref = REF i( row ).", "of REF i( )"],
    ["dref = REF ty_row( int ).", "of REF ty_row( )"],
    ["dref = REF ty_other( row ).", "of REF ty_other( )"],
    ["dref = REF ty_c4( n4 ).", "of REF ty_c4( )"],
    ["dref = REF ty_p6( p5 ).", "of REF ty_p6( )"],
    ["dref = REF ty_c4( ints[ 1 ] ).", "of REF ty_c4( )"],
    ["dref = REF ty_c4( c4(2) ).", "of REF ty_c4( )"],
    // a generic type
    ["dref = REF any( int ).", `generic type "ANY"`],
    ["DATA(new) = REF any( int ).", `generic type "ANY"`],
    ["dref = REF clike( c4 ).", `generic type "CLIKE"`],
    ["dref = REF numeric( int ).", `generic type "NUMERIC"`],
    ["dref = REF simple( int ).", `generic type "SIMPLE"`],
    ["dref = REF csequence( c4 ).", `generic type "CSEQUENCE"`],
    ["dref = REF ty_no_key( ints ).", `generic type "TY_NO_KEY"`],
    ["dref = REF ty_any_ints( ints ).", `generic type "TY_ANY_INTS"`],
  ];
  for (const [statement, message] of errors) {
    it("error, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.map(i => i.getMessage()).join("; ")).to.include(message);
      expect(issues.length).to.equal(1);
    });
  }
});
