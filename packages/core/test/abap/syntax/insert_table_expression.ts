import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, INSERT INTO TABLE converts the result of a constructor expression or a calculation", () => {
  const program = (statement: string): string => `
TYPES ty_c4 TYPE c LENGTH 4.
TYPES: BEGIN OF ty_flat,
         k TYPE c LENGTH 4,
         n TYPE i,
       END OF ty_flat.
TYPES: BEGIN OF ty_other,
         x TYPE c LENGTH 4,
         y TYPE i,
         z TYPE i,
       END OF ty_other.
TYPES: BEGIN OF ty_deep,
         k TYPE string,
         n TYPE i,
       END OF ty_deep.
TYPES ty_generic TYPE STANDARD TABLE OF c WITH DEFAULT KEY.
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_c RETURNING VALUE(r) TYPE ty_c4.
    CLASS-METHODS get_i RETURNING VALUE(r) TYPE i.
    METHODS text RETURNING VALUE(r) TYPE ty_c4.
    DATA field TYPE ty_c4.
    DATA row TYPE ty_flat.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
  METHOD get_c.
  ENDMETHOD.
  METHOD get_i.
  ENDMETHOD.
  METHOD text.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_strlen DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS strlen IMPORTING p TYPE clike RETURNING VALUE(r) TYPE i.
    CLASS-METHODS run.
ENDCLASS.
DATA strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA sorted TYPE SORTED TABLE OF string WITH NON-UNIQUE KEY table_line.
DATA hashed TYPE HASHED TABLE OF string WITH UNIQUE KEY table_line.
DATA header TYPE STANDARD TABLE OF string WITH HEADER LINE.
DATA c4s TYPE STANDARD TABLE OF ty_c4 WITH EMPTY KEY.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA int8s TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA flats TYPE STANDARD TABLE OF ty_flat WITH EMPTY KEY.
DATA deeps TYPE STANDARD TABLE OF ty_deep WITH EMPTY KEY.
DATA supers TYPE STANDARD TABLE OF REF TO lcl_super WITH EMPTY KEY.
DATA subs TYPE STANDARD TABLE OF REF TO lcl_sub WITH EMPTY KEY.
DATA datas TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA voids TYPE STANDARD TABLE OF zcl_not_found=>ty_row WITH EMPTY KEY.
DATA txt TYPE ty_c4.
DATA str TYPE string.
DATA int TYPE i.
DATA pac TYPE p LENGTH 8 DECIMALS 2.
DATA other TYPE ty_other.
DATA obj TYPE REF TO lcl_super.
DATA dref TYPE REF TO data.
DATA string_ref TYPE REF TO string.
FIELD-SYMBOLS <string> TYPE string.
FIELD-SYMBOLS <any> TYPE ANY TABLE.
FIELD-SYMBOLS <generic> TYPE ty_generic.
CLASS lcl_strlen IMPLEMENTATION.
  METHOD strlen.
  ENDMETHOD.
  METHOD run.
    ${statement.startsWith("METHOD ") ? statement.substring(7) : ""}
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
${statement.startsWith("METHOD ") ? "" : statement}`;

  const ok = [
    // constructor expressions
    "INSERT CONV ty_c4( str ) INTO TABLE strings.",
    "INSERT CONV ty_c4( str ) INTO TABLE ints.",
    "INSERT CONV i( txt ) INTO TABLE int8s.",
    "INSERT CONV string( txt ) INTO TABLE ints.",
    "INSERT CONV #( txt ) INTO TABLE strings.",
    "INSERT VALUE ty_c4( ) INTO TABLE strings.",
    "INSERT VALUE #( ) INTO TABLE strings.",
    "INSERT VALUE ty_other( x = 'a' ) INTO TABLE flats.",
    "INSERT COND ty_c4( WHEN int = 1 THEN txt ) INTO TABLE strings.",
    "INSERT COND #( WHEN int = 1 THEN txt ) INTO TABLE strings.",
    "INSERT SWITCH ty_c4( int WHEN 1 THEN txt ) INTO TABLE strings.",
    "INSERT SWITCH #( int WHEN 1 THEN txt ) INTO TABLE strings.",
    "INSERT REDUCE i( INIT x = 0 FOR w IN ints NEXT x = x + w ) INTO TABLE int8s.",
    "INSERT EXACT ty_c4( str ) INTO TABLE strings.",
    "INSERT EXACT i( txt ) INTO TABLE int8s.",
    "INSERT CORRESPONDING ty_flat( other ) INTO TABLE flats.",
    "INSERT CORRESPONDING #( other ) INTO TABLE deeps.",
    // references
    "INSERT NEW lcl_sub( ) INTO TABLE supers.",
    "INSERT CAST lcl_sub( obj ) INTO TABLE supers.",
    "INSERT CAST lcl_sub( obj ) INTO TABLE subs.",
    "INSERT NEW i( 1 ) INTO TABLE datas.",
    "INSERT REF #( int ) INTO TABLE datas.",
    // with a chain behind it
    "INSERT CAST lcl_sub( obj )->field INTO TABLE strings.",
    "INSERT CAST lcl_sub( obj )->text( ) INTO TABLE strings.",
    "INSERT CAST lcl_sub( obj )->row-n INTO TABLE int8s.",
    "INSERT CAST i( dref )->* INTO TABLE int8s.",
    "INSERT CAST ty_flat( dref )->k INTO TABLE strings.",
    "INSERT NEW lcl_super( )->field INTO TABLE strings.",
    "INSERT NEW lcl_super( )->text( ) INTO TABLE strings.",
    // calculations and numeric functions
    "INSERT int + 1 INTO TABLE int8s.",
    "INSERT - int INTO TABLE int8s.",
    "INSERT ( int + 1 ) INTO TABLE int8s.",
    "INSERT ( int + 1 ) * 2 INTO TABLE int8s.",
    "INSERT CONV i( txt ) + 1 INTO TABLE int8s.",
    "INSERT strlen( txt ) INTO TABLE int8s.",
    "INSERT lines( ints ) INTO TABLE int8s.",
    "INSERT abs( int ) INTO TABLE int8s.",
    "INSERT nmax( val1 = int val2 = 2 ) INTO TABLE int8s.",
    "INSERT round( val = pac dec = 1 ) INTO TABLE ints.",
    "METHOD INSERT strlen( 'a' ) + 1 INTO TABLE int8s.",
    // all kinds of tables, and the additions
    "INSERT CONV ty_c4( str ) INTO TABLE sorted.",
    "INSERT CONV ty_c4( str ) INTO TABLE hashed.",
    "INSERT CONV ty_c4( str ) INTO TABLE header.",
    "INSERT CONV ty_c4( str ) INTO TABLE header[].",
    "INSERT CONV ty_c4( str ) INTO TABLE <any>.",
    "INSERT CONV ty_c4( str ) INTO TABLE <generic>.",
    "INSERT CONV ty_c4( str ) INTO TABLE voids.",
    "INSERT CONV zcl_not_found=>ty_field( str ) INTO TABLE int8s.",
    "INSERT CONV ty_c4( str ) INTO TABLE strings ASSIGNING <string>.",
    "INSERT CONV ty_c4( str ) INTO TABLE strings REFERENCE INTO string_ref.",
    "INSERT CONV ty_c4( str ) INTO TABLE strings REFERENCE INTO DATA(inline).\nstring_ref = inline.",
    "INSERT txt INTO strings INDEX 1 REFERENCE INTO DATA(inline).\nstring_ref = inline.",
    "INSERT CONV ty_c4( str ) INTO TABLE <generic> REFERENCE INTO DATA(inline).",
    // compatible
    "INSERT lcl_super=>get_c( ) INTO TABLE c4s.",
    "INSERT lcl_super=>get_i( ) INTO TABLE ints.",
    "INSERT txt && txt INTO TABLE strings.",
    "INSERT INITIAL LINE INTO TABLE strings.",
    "INSERT LINES OF c4s INTO TABLE strings.",
  ];

  const notCompatible = [
    // a data object, a method call, a table expression or a string expression is not converted
    "INSERT txt INTO TABLE strings.",
    "INSERT int INTO TABLE int8s.",
    "INSERT obj->field INTO TABLE strings.",
    "INSERT lcl_super=>get_c( ) INTO TABLE strings.",
    "INSERT lcl_super=>get_i( ) INTO TABLE int8s.",
    "INSERT c4s[ 1 ] INTO TABLE strings.",
    "INSERT flats[ 1 ]-n INTO TABLE int8s.",
    "INSERT |{ txt }| INTO TABLE ints.",
    "INSERT txt && txt INTO TABLE ints.",
    "INSERT CONV string( txt ) && txt INTO TABLE ints.",
    "INSERT to_upper( txt ) INTO TABLE ints.",
    "DATA(inline) = CONV ty_c4( str ).\nINSERT inline INTO TABLE strings.",
    // a method with the name of a built-in function
    "METHOD INSERT strlen( 'a' ) INTO TABLE int8s.",
    // no conversion exists
    "INSERT VALUE ty_flat( k = 'a' ) INTO TABLE strings.",
    "INSERT VALUE ty_flat( k = 'a' ) INTO TABLE deeps.",
    "INSERT CORRESPONDING ty_flat( other ) INTO TABLE deeps.",
    "INSERT CONV ty_c4( str ) INTO TABLE deeps.",
    "INSERT CONV ty_c4( str ) INTO TABLE supers.",
    "INSERT NEW lcl_super( ) INTO TABLE subs.",
    "INSERT NEW lcl_super( ) INTO TABLE strings.",
    "INSERT CAST lcl_super( obj ) INTO TABLE subs.",
  ];

  for (const statement of ok) {
    it("ok, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
    });
  }

  for (const statement of notCompatible) {
    it("error, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.equal("Types not compatible");
    });
  }

  it("error, the generic row type of ANY TABLE is not possible for an inline declaration", () => {
    const issues = runProgram(program("INSERT txt INTO TABLE <any> REFERENCE INTO DATA(inline)."));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("cannot be generic");
  });
});
