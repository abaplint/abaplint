import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, CONV with references", () => {
  const abap = (statement: string) => `
INTERFACE lif.
ENDINTERFACE.
INTERFACE lif_sub.
  INTERFACES lif.
ENDINTERFACE.
CLASS lcl_a DEFINITION.
ENDCLASS.
CLASS lcl_b DEFINITION INHERITING FROM lcl_a.
  PUBLIC SECTION.
    INTERFACES lif_sub.
ENDCLASS.
CLASS lcl_other DEFINITION.
ENDCLASS.
TYPES ref_a TYPE REF TO lcl_a.
TYPES ref_b TYPE REF TO lcl_b.
TYPES tab_a TYPE STANDARD TABLE OF ref_a WITH EMPTY KEY.
TYPES tab_b TYPE STANDARD TABLE OF ref_b WITH EMPTY KEY.
TYPES: BEGIN OF struc_a, k TYPE i, o TYPE ref_a, END OF struc_a.
TYPES: BEGIN OF struc_b, k TYPE i, o TYPE ref_b, END OF struc_b.
TYPES: BEGIN OF deep_a, k TYPE i, t TYPE tab_a, END OF deep_a.
TYPES: BEGIN OF deep_b, k TYPE i, t TYPE tab_b, END OF deep_b.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS raised EXPORTING VALUE(p) TYPE REF TO lcl_a.
    METHODS constructor IMPORTING p TYPE REF TO lcl_a OPTIONAL.
    METHODS event IMPORTING p TYPE REF TO lcl_b.
    CLASS-METHODS a IMPORTING p TYPE REF TO lcl_a RETURNING VALUE(r) TYPE REF TO lcl_a.
    CLASS-METHODS b IMPORTING p TYPE REF TO lcl_b.
    CLASS-METHODS intf IMPORTING p TYPE REF TO lif.
    CLASS-METHODS dref IMPORTING p TYPE REF TO data.
    CLASS-METHODS int IMPORTING p TYPE i.
    CLASS-METHODS simple IMPORTING p TYPE simple.
    CLASS-METHODS tab IMPORTING p TYPE tab_a.
    CLASS-METHODS get RETURNING VALUE(r) TYPE tab_b.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD event.
    RAISE EVENT raised EXPORTING p = CONV #( p ).
  ENDMETHOD.
  METHOD a.
  ENDMETHOD.
  METHOD b.
  ENDMETHOD.
  METHOD intf.
  ENDMETHOD.
  METHOD dref.
  ENDMETHOD.
  METHOD int.
  ENDMETHOD.
  METHOD simple.
  ENDMETHOD.
  METHOD tab.
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
DATA a TYPE ref_a.
DATA b TYPE ref_b.
DATA obj TYPE REF TO object.
DATA other TYPE REF TO lcl_other.
DATA dref TYPE REF TO data.
DATA iref TYPE REF TO i.
DATA int TYPE i.
DATA str TYPE string.
DATA float TYPE f.
DATA ins TYPE REF TO lcl.
DATA ta TYPE tab_a.
DATA tb TYPE tab_b.
DATA tobj TYPE STANDARD TABLE OF REF TO object WITH EMPTY KEY.
DATA tother TYPE STANDARD TABLE OF REF TO lcl_other WITH EMPTY KEY.
DATA tlif TYPE STANDARD TABLE OF REF TO lif WITH EMPTY KEY.
DATA tsub TYPE STANDARD TABLE OF REF TO lif_sub WITH EMPTY KEY.
DATA tdref TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA tiref TYPE STANDARD TABLE OF REF TO i WITH EMPTY KEY.
DATA tint8 TYPE STANDARD TABLE OF REF TO int8 WITH EMPTY KEY.
DATA tint TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA tvoid TYPE STANDARD TABLE OF REF TO zcl_void WITH EMPTY KEY.
DATA def_a TYPE STANDARD TABLE OF ref_a WITH DEFAULT KEY.
DATA sorted_a TYPE SORTED TABLE OF ref_a WITH UNIQUE KEY table_line.
DATA sorted_b TYPE SORTED TABLE OF ref_b WITH UNIQUE KEY table_line.
DATA hashed_a TYPE HASHED TABLE OF ref_a WITH UNIQUE KEY table_line.
DATA head_a TYPE STANDARD TABLE OF ref_a WITH DEFAULT KEY WITH HEADER LINE.
DATA head_b TYPE STANDARD TABLE OF ref_b WITH DEFAULT KEY WITH HEADER LINE.
DATA nested_a TYPE STANDARD TABLE OF tab_a WITH EMPTY KEY.
DATA nested_b TYPE STANDARD TABLE OF tab_b WITH EMPTY KEY.
DATA sa TYPE struc_a.
DATA sb TYPE struc_b.
DATA da TYPE deep_a.
DATA db TYPE deep_b.
DATA tsa TYPE STANDARD TABLE OF struc_a WITH EMPTY KEY.
DATA tsb TYPE STANDARD TABLE OF struc_b WITH EMPTY KEY.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.

START-OF-SELECTION.
  ${statement}`;

  const valid = [
    // rows
    "ta = CONV #( tb ).",
    "ta = CONV #( ta ).",
    "ta = CONV tab_a( tb ).",
    "DATA(conv) = CONV tab_a( tb ).",
    "ta = CONV #( LET x = tb IN x ).",
    "ta = CONV #( lcl=>get( ) ).",
    "ta = CONV #( VALUE tab_b( ( b ) ) ).",
    "tobj = CONV #( tb ).",
    "tobj = CONV #( tlif ).",
    "tlif = CONV #( tb ).",
    "tlif = CONV #( tsub ).",
    "tdref = CONV #( tiref ).",
    "tiref = CONV #( tiref ).",
    "nested_a = CONV #( nested_b ).",
    "ta = CONV #( tvoid ).",
    "tvoid = CONV #( tb ).",
    // the kind and the key of the table do not matter
    "def_a = CONV #( tb ).",
    "sorted_a = CONV #( tb ).",
    "hashed_a = CONV #( sorted_b ).",
    "ta = CONV #( sorted_b ).",
    // header lines
    "head_a[] = CONV #( head_b[] ).",
    "ta = CONV #( head_b[] ).",
    // components
    "sa = CONV #( sb ).",
    "tsa = CONV #( tsb ).",
    "da = CONV #( db ).",
    // generic
    "ta = CONV #( <any> ).",
    "ta = CONV #( <tab> ).",
    "<any> = CONV #( a ).",
    "<any> = CONV #( tb ).",
    "<tab> = CONV #( tb ).",
    // actual parameters
    "lcl=>tab( CONV #( tb ) ).",
    "lcl=>a( CONV #( b ) ).",
    "lcl=>a( CONV #( a ) ).",
    "lcl=>a( p = CONV #( b ) ).",
    "lcl=>a( EXPORTING p = CONV #( b ) ).",
    "lcl=>a( CONV #( NEW lcl_b( ) ) ).",
    "lcl=>a( CONV #( LET x = 1 IN b ) ).",
    "lcl=>a( CONV #( <any> ) ).",
    "lcl=>intf( CONV #( b ) ).",
    "lcl=>dref( CONV #( iref ) ).",
    "a = lcl=>a( CONV #( b ) ).",
    "CALL METHOD lcl=>a EXPORTING p = CONV #( b ).",
    "ins = NEW lcl( CONV #( b ) ).",
    "ins = NEW lcl( p = CONV #( b ) ).",
    "CREATE OBJECT ins EXPORTING p = CONV #( b ).",
  ];

  const invalid = [
    // rows
    "tb = CONV #( ta ).",
    "tb = CONV tab_b( ta ).",
    "ta = CONV #( tobj ).",
    "ta = CONV #( tother ).",
    "tb = CONV #( tlif ).",
    "tsub = CONV #( tlif ).",
    "tlif = CONV #( ta ).",
    "tiref = CONV #( tdref ).",
    "tiref = CONV #( tint8 ).",
    "tobj = CONV #( tdref ).",
    "tdref = CONV #( tb ).",
    "tint = CONV #( tiref ).",
    "ta = CONV #( tint ).",
    "sorted_b = CONV #( ta ).",
    "nested_b = CONV #( nested_a ).",
    // components
    "sb = CONV #( sa ).",
    "tsb = CONV #( tsa ).",
    "db = CONV #( da ).",
    // elementary and generic elementary types
    "str = CONV #( a ).",
    "int = CONV #( dref ).",
    "float = CONV #( iref ).",
    "float = CONV #( ta ).",
    "lcl=>simple( CONV #( ta ) ).",
    "lcl=>simple( CONV #( sa ) ).",
    // actual parameters
    "lcl=>b( CONV #( a ) ).",
    "lcl=>a( CONV #( other ) ).",
    "lcl=>a( CONV #( obj ) ).",
    "lcl=>a( CONV #( str ) ).",
    "lcl=>dref( CONV #( a ) ).",
    "lcl=>int( CONV #( a ) ).",
  ];

  const target = [
    "a = CONV #( b ).",
    "a = CONV #( a ).",
    "a = CONV #( str ).",
    "a = CONV #( <any> ).",
    "a ?= CONV #( obj ).",
    "dref = CONV #( iref ).",
    "DATA(conv) = CONV ref_a( b ).",
    "sa-o = CONV #( b ).",
    "sa = VALUE #( o = CONV #( b ) ).",
    "ta = VALUE #( ( CONV #( b ) ) ).",
    "APPEND CONV #( b ) TO ta.",
    "a = COND #( WHEN int = 1 THEN CONV #( b ) ).",
    // a named type is refused for a parameter too
    "lcl=>a( CONV ref_a( b ) ).",
    "lcl=>a( p = CONV ref_a( b ) ).",
    "lcl=>a( CONV #( CONV #( b ) ) ).",
  ];

  for (const statement of valid) {
    it(statement + " ok", () => {
      expect(runProgram(abap(statement)).map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  for (const statement of invalid) {
    it(statement + " not compatible", () => {
      const issues = runProgram(abap(statement));
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("CONV: Types not compatible");
    });
  }

  for (const statement of target) {
    it(statement + " the target type is a reference", () => {
      const issues = runProgram(abap(statement));
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("cannot be a reference");
    });
  }
});
