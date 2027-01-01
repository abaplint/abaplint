import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {BlockIndentation, BlockIndentationConf} from "../../src/rules";
import {Issue} from "../../src/issue";
import {testRuleFixAll} from "./_utils";
import {applyEditSingle} from "../../src/edit_helper";

const full: BlockIndentationConf = {...new BlockIndentationConf(), fullFormat: true};

function findIssues(abap: string, conf = full): readonly Issue[] {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
  const rule = new BlockIndentation();
  rule.setConfig(conf);
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

const fixes: {title: string, input: string, output: string}[] = [
  {
    title: "blanks",
    input: `a   = 1 +   2 .
DATA :  b   TYPE i  ,c TYPE i.
foo(   a = |x   { b }   y| ).
`,
    output: `a = 1 + 2.
DATA:
  b TYPE i,
  c TYPE i.
foo( a = |x   { b }   y| ).
`,
  },
  {
    title: "conditions",
    input: `IF a   = 1 AND
 b = 2 AND NOT ( c = 3
 OR d = 4 ) OR foo( x = 1
  y = 2 ) = 3.
ENDIF.
LOOP AT tab INTO row WHERE a = 1
                       AND ( b = 2 OR
 c = 3 ).
ENDLOOP.
x = xsdbool( a = 1
 AND b = 2 ).
`,
    output: `IF a = 1 AND b = 2 AND NOT ( c = 3 OR d = 4 ) OR foo( x = 1 y = 2 ) = 3.
ENDIF.
LOOP AT tab INTO row WHERE a = 1 AND ( b = 2 OR c = 3 ).
ENDLOOP.
x = xsdbool( a = 1 AND b = 2 ).
`,
  },
  {
    title: "comments in a condition",
    input: `IF a = 1 AND " first
     b = 2
* second
     AND c = 3 " third
     .
ENDIF.
`,
    output: `IF a = 1
    AND " first
      b = 2
    " second
    AND c = 3 " third
.
ENDIF.
`,
  },
  {
    title: "calculations",
    input: `x = |a| &&
 |b| && |c| &&
      |d|.
x = ( a + b
 * c ) * 2 -
  3.
x = 'a' &
  'b'.
foo( a = 1 +
  2 b = 3 ).
x =
      y.
`,
    output: `x = |a| && |b| && |c| && |d|.
x = ( a + b * c ) * 2 - 3.
x = 'a' & 'b'.
foo( a = 1 + 2 b = 3 ).
x = y.
`,
  },
  {
    title: "parameters without brackets",
    input: `FORM foo USING a TYPE i
   b CHANGING c RAISING cx.
  PERFORM bar USING a
     b IF FOUND.
  CREATE OBJECT x TYPE y EXPORTING a   = 1
 b = 2 EXCEPTIONS foo = 1.
  RAISE EXCEPTION TYPE cx EXPORTING a = 1
 textid = 2.
  CALL METHOD foo->bar EXPORTING a = 1
  IMPORTING b = c.
  CALL FUNCTION 'FOO' DESTINATION dest EXPORTING a   = 1
      bcd = foo( x = 1
                 y = 2 ) TABLES t = tab
    EXCEPTIONS system_failure = 1 MESSAGE text OTHERS = 2
    .
ENDFORM.
`,
    output: `FORM foo
    USING
      a TYPE i
      b
    CHANGING
      c
    RAISING
      cx.
  PERFORM bar USING a b IF FOUND.
  CREATE OBJECT x TYPE y
    EXPORTING
      a = 1
      b = 2
    EXCEPTIONS
      foo = 1.
  RAISE EXCEPTION TYPE cx EXPORTING a = 1 textid = 2.
  CALL METHOD foo->bar
    EXPORTING
      a = 1
    IMPORTING
      b = c.
  CALL FUNCTION 'FOO' DESTINATION dest
    EXPORTING
      a   = 1
      bcd = foo( x = 1 y = 2 )
    TABLES
      t = tab
    EXCEPTIONS
      system_failure = 1 MESSAGE text
      OTHERS         = 2.
ENDFORM.
`,
  },
  {
    title: "select",
    input: `SELECT SINGLE a b
     INTO (x, y) FROM tab
 WHERE a = 1   AND b IN (
 SELECT c FROM d
   WHERE e = 1 ).
SELECT a~f, b~g AS h,
    COUNT( * ) AS cnt
 FROM tab AS a INNER JOIN tob AS b ON a~x = b~x
     AND a~y = b~y
   FOR ALL ENTRIES IN @lt WHERE a~z = @lt-z GROUP BY a~f
    ORDER BY a~f INTO TABLE @DATA(res) UP TO 10 ROWS.
SELECT a FROM t
UNION ALL
SELECT b FROM u INTO TABLE @DATA(v).
WITH +a AS ( SELECT x,
 y FROM t ) SELECT * FROM +a INTO TABLE @DATA(w).
`,
    output: `SELECT SINGLE a b INTO (x, y) FROM tab WHERE a = 1 AND b IN ( SELECT c FROM d WHERE e = 1 ).
SELECT a~f, b~g AS h, COUNT( * ) AS cnt
  FROM tab AS a
  INNER JOIN tob AS b ON a~x = b~x AND a~y = b~y
  FOR ALL ENTRIES IN @lt
  WHERE a~z = @lt-z
  GROUP BY a~f
  ORDER BY a~f
  INTO TABLE @DATA(res)
  UP TO 10 ROWS.
SELECT a FROM t UNION ALL SELECT b FROM u INTO TABLE @DATA(v).
WITH +a AS ( SELECT x, y FROM t ) SELECT * FROM +a INTO TABLE @DATA(w).
`,
  },
  {
    title: "components",
    input: `READ TABLE tab INTO row
  WITH TABLE KEY k COMPONENTS a = 1
     b   = 2 TRANSPORTING NO FIELDS.
x = tab[ KEY k a = 1
  b = 2 ]-c.
y = CORRESPONDING #( foo MAPPING a = b
  ( c = d MAPPING e = f ) g = h EXCEPT i j ).
z = COND #( WHEN a = 1 THEN THROW cx( textid = 1
  b = 2 ) ELSE 2 ).
`,
    output: `READ TABLE tab INTO row WITH TABLE KEY k COMPONENTS a = 1 b = 2 TRANSPORTING NO FIELDS.
x = tab[ KEY k a = 1 b = 2 ]-c.
y = CORRESPONDING #( foo MAPPING a = b ( c = d MAPPING e = f ) g = h EXCEPT i j ).
z = COND #( WHEN a = 1 THEN THROW cx( textid = 1 b = 2 ) ELSE 2 ).
`,
  },
  {
    title: "chains",
    input: `DATA: a      TYPE i,
        bcd    TYPE string, " comment
          " other
        e TYPE i ##NEEDED, f TYPE i
        .
TYPES: BEGIN OF ty,
  a TYPE i,
  BEGIN OF sub,
  b TYPE i,
  END OF sub,
  END OF ty,
  tt TYPE STANDARD TABLE OF ty
     WITH EMPTY KEY.
WRITE: / foo( a = 1 ), bar( a = 1
  b = 2 ).
`,
    output: `DATA:
  a   TYPE i,
  bcd TYPE string, " comment
  " other
  e TYPE i ##NEEDED,
  f TYPE i.
TYPES:
  BEGIN OF ty,
    a TYPE i,
    BEGIN OF sub,
      b TYPE i,
    END OF sub,
  END OF ty,
  tt TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
WRITE: / foo( a = 1 ), bar( a = 1 b = 2 ).
`,
  },
  {
    title: "definitions of methods and events",
    input: `CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    EVENTS changed EXPORTING VALUE(a) TYPE i
      VALUE(b) TYPE i OPTIONAL.
    METHODS foo ABSTRACT IMPORTING !a   TYPE i
                         VALUE(bcd) TYPE i DEFAULT 2
                         c TYPE i OPTIONAL PREFERRED PARAMETER a
               EXPORTING d TYPE i CHANGING e TYPE i
               RAISING cx_static_check RESUMABLE(cx_dynamic_check).
    METHODS: bar IMPORTING a TYPE i RETURNING VALUE(r) TYPE i, moo
      EXCEPTIONS failed other,
      on_event FOR EVENT changed OF lcl
        IMPORTING a b.
ENDCLASS.
`,
    output: `CLASS lcl DEFINITION ABSTRACT.
PUBLIC SECTION.
  EVENTS changed EXPORTING VALUE(a) TYPE i VALUE(b) TYPE i OPTIONAL.
  METHODS foo ABSTRACT
    IMPORTING
      !a         TYPE i
      VALUE(bcd) TYPE i DEFAULT 2
      c          TYPE i OPTIONAL
      PREFERRED PARAMETER a
    EXPORTING
      d TYPE i
    CHANGING
      e TYPE i
    RAISING
      cx_static_check
      RESUMABLE(cx_dynamic_check).
  METHODS:
    bar
      IMPORTING
        a TYPE i
      RETURNING
        VALUE(r) TYPE i,
    moo EXCEPTIONS failed other,
    on_event FOR EVENT changed OF lcl IMPORTING a b.
ENDCLASS.
`,
  },
  {
    title: "indentation, comments, case and lines",
    input: "\n\nclass lcl DEFINITION.\npublic section.\n\" about foo\nmethods FOO.   \" trailing\ntypes begin of ty.\n  include type bar.\ntypes end of ty.\nendclass.\nCLASS lcl IMPLEMENTATION.\nMETHOD foo.\nif a = 1. b = 2.\" x\n\" in the block\nelse.\n\" else\n   \n\n\ntry.\nfoo( ).   \n* star\n\" in front of catch\ncatch cx.\nendtry.\ncase a.\nwhen 1.\n      \" about the next one\n      when 2.\nendcase.\nendif.\n\tbar( ).\nENDMETHOD.\nENDCLASS.\n\n",
    output: `CLASS lcl DEFINITION.
PUBLIC SECTION.
  " about foo
  METHODS foo. " trailing
  TYPES BEGIN OF ty.
    INCLUDE TYPE bar.
  TYPES END OF ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    IF a = 1.
      b = 2. " x
      " in the block
    ELSE.
      " else

      TRY.
        foo( ).
        " star
        " in front of catch
      CATCH cx.
      ENDTRY.
      CASE a.
      WHEN 1.
      " about the next one
      WHEN 2.
      ENDCASE.
    ENDIF.
    bar( ).
  ENDMETHOD.
ENDCLASS.
`,
  },
  {
    title: "macros",
    input: `DEFINE mac.
  a   =  &1.
END-OF-DEFINITION.
IF a = 1.
mac   1
   2.
ENDIF.
`,
    output: `DEFINE mac.
  a   =  &1.
END-OF-DEFINITION.
IF a = 1.
  mac   1
     2.
ENDIF.
`,
  },
  {
    title: "parser error, the indentation is not known",
    input: `   parser   error  .
     a   = 2.
`,
    output: `   parser   error  .
a = 2.
`,
  },
  {
    title: "CRLF",
    input: "IF a = 1\r\n    AND b = 2.\r\n\r\n\r\nfoo( a = 1\r\n b = 2 ).  \r\nENDIF.",
    output: "IF a = 1 AND b = 2.\r\n\r\n  foo( a = 1 b = 2 ).\r\nENDIF.\r\n",
  },
  {
    title: "a line break that is added is a reason for more",
    input: "READ TABLE tab ASSIGNING\n  <row> WITH KEY\n  a = 1.\nREAD TABLE tab INTO row WITH KEY a = foo( b = 1\n  c = 2 ).\n",
    output: `READ TABLE tab ASSIGNING <row> WITH KEY a = 1.
READ TABLE tab INTO row WITH KEY a = foo( b = 1 c = 2 ).
`,
  },
  {
    title: "internal tables",
    input: `LOOP AT tab INTO row USING KEY sorted FROM 1 TO 5 WHERE a = 1
 AND b = 2.
ENDLOOP.
LOOP AT tab
 INTO row WHERE a = 1 GROUP BY ( a = row-a
 size = GROUP SIZE )
 ASCENDING ASSIGNING <group>.
ENDLOOP.
LOOP AT tab INTO row
 GROUP BY row-a INTO key.
ENDLOOP.
READ TABLE tab INTO row WITH KEY a = 1
  b = 2 TRANSPORTING NO FIELDS.
READ TABLE tab INTO row WITH KEY a = 1 b = 2
  BINARY SEARCH.
DELETE TABLE tab WITH TABLE KEY a = 1
  b = 2.
DELETE ADJACENT DUPLICATES FROM tab
  COMPARING a.
MODIFY tab FROM row TRANSPORTING a b WHERE a = 1
  AND b = 2.
x = VALUE #( FOR GROUPS g OF w IN t WHERE ( a = 1 ) GROUP BY ( a = w-a
  b = w-b ) ( g ) ).
`,
    output: `LOOP AT tab INTO row USING KEY sorted FROM 1 TO 5 WHERE a = 1 AND b = 2.
ENDLOOP.
LOOP AT tab INTO row
    WHERE a = 1
    GROUP BY ( a = row-a size = GROUP SIZE ) ASCENDING
    ASSIGNING <group>.
ENDLOOP.
LOOP AT tab INTO row GROUP BY row-a INTO key.
ENDLOOP.
READ TABLE tab INTO row WITH KEY a = 1 b = 2 TRANSPORTING NO FIELDS.
READ TABLE tab INTO row WITH KEY a = 1 b = 2 BINARY SEARCH.
DELETE TABLE tab WITH TABLE KEY a = 1 b = 2.
DELETE ADJACENT DUPLICATES FROM tab COMPARING a.
MODIFY tab FROM row TRANSPORTING a b WHERE a = 1 AND b = 2.
x = VALUE #(
  FOR GROUPS g OF w IN t
  WHERE ( a = 1 )
  GROUP BY ( a = w-a b = w-b )
  ( g )
).
`,
  },
  {
    title: "several sections are never on one line",
    input: `me->two( EXPORTING i_a = 1 IMPORTING e_b = l_b ).
me->count = me->add( i_a = 1 i_b = 2 ).
me->one( i_a = 1 ).
me->one( EXPORTING i_a = 1 ).
me->one( i_a = me->add( i_a = 1 i_b = 2 ) ).
x = VALUE #( a = 1 b = 2 ).
x = VALUE #( ( a = 1 b = 2 ) ( a = 1 b = 2 ) ).
o = NEW lcl( a = 1 b = 2 ).
RAISE EXCEPTION NEW lcx( a = 1 b = 2 ).
RAISE EXCEPTION TYPE lcx EXPORTING a = 1 b = 2.
RAISE EXCEPTION TYPE lcx EXPORTING a = 1.
IF me->add( i_a = 1 i_b = 2 ) = 3 AND x = 1.
ENDIF.
s = |a { me->add( i_a = 1 i_b = 2 ) }|.
CALL FUNCTION 'X' EXPORTING a = 1 EXCEPTIONS OTHERS = 1.
CALL METHOD foo->bar EXPORTING a = 1 b = 2.
PERFORM foo USING a b.
PERFORM foo USING a.
WRITE: / me->add( i_a = 1 i_b = 2 ), b.
a = 1. me->add( i_a = 1 i_b = 2 ). " c
s = replace( val = s sub = \`a\` with = \`b\` ).
CLASS lcl DEFINITION.
PUBLIC SECTION.
METHODS a IMPORTING x TYPE i y TYPE i.
METHODS a2 IMPORTING x TYPE i RETURNING VALUE(r) TYPE i.
METHODS a3 IMPORTING VALUE(x) TYPE i.
METHODS: b IMPORTING x TYPE i y TYPE i, c.
METHODS: d IMPORTING x TYPE i, e.
ENDCLASS.
`,
    output: `me->two(
  EXPORTING
    i_a = 1
  IMPORTING
    e_b = l_b
).
me->count = me->add( i_a = 1 i_b = 2 ).
me->one( i_a = 1 ).
me->one( EXPORTING i_a = 1 ).
me->one( i_a = me->add( i_a = 1 i_b = 2 ) ).
x = VALUE #( a = 1 b = 2 ).
x = VALUE #( ( a = 1 b = 2 ) ( a = 1 b = 2 ) ).
o = NEW lcl( a = 1 b = 2 ).
RAISE EXCEPTION NEW lcx( a = 1 b = 2 ).
RAISE EXCEPTION TYPE lcx EXPORTING a = 1 b = 2.
RAISE EXCEPTION TYPE lcx EXPORTING a = 1.
IF me->add( i_a = 1 i_b = 2 ) = 3 AND x = 1.
ENDIF.
s = |a { me->add( i_a = 1 i_b = 2 ) }|.
CALL FUNCTION 'X'
  EXPORTING
    a = 1
  EXCEPTIONS
    OTHERS = 1.
CALL METHOD foo->bar EXPORTING a = 1 b = 2.
PERFORM foo USING a b.
PERFORM foo USING a.
WRITE: / me->add( i_a = 1 i_b = 2 ), b.
a = 1.
me->add( i_a = 1 i_b = 2 ). " c
s = replace( val = s sub = \`a\` with = \`b\` ).
CLASS lcl DEFINITION.
PUBLIC SECTION.
  METHODS a IMPORTING x TYPE i y TYPE i.
  METHODS a2
    IMPORTING
      x TYPE i
    RETURNING
      VALUE(r) TYPE i.
  METHODS a3 IMPORTING VALUE(x) TYPE i.
  METHODS:
    b IMPORTING x TYPE i y TYPE i,
    c.
  METHODS:
    d IMPORTING x TYPE i,
    e.
ENDCLASS.
`,
  },
  {
    title: "short lists are on one line",
    input: `me->one(
  i_a = 1
).
me->one( EXPORTING
 i_a =
  1 ).
me->one(
  2 ).
me->one(
).
me->one(
  i_a = me->one(
    i_a = 1
  )
).
me->one( me->add( i_a = 1 i_b = 2 ) ).
me->one( " comment
  1 ).
me->one( i_a = 1 +
  2 ).
x = CONV i(
  y ).
o = NEW lcl(
  a = 1 ).
CALL FUNCTION 'X'
  EXPORTING
    a = 1.
CALL FUNCTION 'X'
  EXPORTING
    a = 1

  EXCEPTIONS

    b = 2.
me->one(
  i_a = \`xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\` ).
`,
    output: `me->one( i_a = 1 ).
me->one( EXPORTING i_a = 1 ).
me->one( 2 ).
me->one( ).
me->one( i_a = me->one( i_a = 1 ) ).
me->one( me->add( i_a = 1 i_b = 2 ) ).
me->one( " comment
  1
).
me->one( i_a = 1 + 2 ).
x = CONV i( y ).
o = NEW lcl( a = 1 ).
CALL FUNCTION 'X' EXPORTING a = 1.
CALL FUNCTION 'X'
  EXPORTING
    a = 1
  EXCEPTIONS
    b = 2.
me->one(
  i_a = \`xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\`
).
`,
  },
  {
    title: "empty lines and pragmas",
    input: `DATA: a TYPE i,

  b TYPE i ##no_text.
CLASS lcl IMPLEMENTATION.
METHOD a.
ENDMETHOD.
METHOD b.
ENDMETHOD. " x
" comment
METHOD c.
ENDMETHOD. METHOD d.
ENDMETHOD.   
METHOD e.
ENDMETHOD.


METHOD f.
ENDMETHOD.
ENDCLASS.
`,
    output: `DATA:
  a TYPE i,

  b TYPE i ##NO_TEXT.
CLASS lcl IMPLEMENTATION.
  METHOD a.
  ENDMETHOD.

  METHOD b.
  ENDMETHOD. " x

  " comment
  METHOD c.
  ENDMETHOD.

  METHOD d.
  ENDMETHOD.

  METHOD e.
  ENDMETHOD.

  METHOD f.
  ENDMETHOD.
ENDCLASS.
`,
  },
  {
    title: "components and rows of VALUE and NEW",
    input: `x = VALUE #( a = 1 b = 2 ).
x = VALUE #( a = 1 ).
x = VALUE #(
  a = 1
).
x = VALUE #(
  a = 1
    + 2
).
x = VALUE #(
).
x = VALUE #( ( a = 1 b = 2 ) ( a = 1 b = 2 ) ).
x = VALUE #( ( a = 1 ) ).
x = VALUE #( ( a = 1 ) ( a = 2 ) ).
x = VALUE #( ( 1 ) ( 2 ) ).
x = VALUE #( (
  1
) ).
x = VALUE #( ( sign = 'I' option = 'EQ' low = 1 ) ).
x = VALUE #( BASE x ( 1 ) ).
x = VALUE #( FOR y IN z ( y ) ).
x = VALUE #( a = 1 ( b = 2 ) ( b = 3 ) ).
x = VALUE #( t[ 1 ] OPTIONAL ).
x = VALUE #(
  t[ 1 ] OPTIONAL ).
x = VALUE #( t[ a = 1 b = 2 ] DEFAULT 1 ).
x = VALUE #( ( LINES OF
  a FROM 1 TO 2 ) ).
x = NEW ty( a = 1 b = 2 ).
x = NEW ty( ( 1 ) ( 2 ) ).
x = NEW i(
  1 ).
x = VALUE ty( LET a = 1 IN b = a ).
me->one( VALUE #( a = 1 b = 2 ) ).
me->one( i_a = VALUE #( ( a = 1 ) ) ).
x = VALUE #( a = VALUE #( b = 1 ) ).
x = VALUE #( a = 1 ##NEEDED
).
`,
    output: `x = VALUE #( a = 1 b = 2 ).
x = VALUE #( a = 1 ).
x = VALUE #( a = 1 ).
x = VALUE #( a = 1 + 2 ).
x = VALUE #( ).
x = VALUE #( ( a = 1 b = 2 ) ( a = 1 b = 2 ) ).
x = VALUE #( ( a = 1 ) ).
x = VALUE #( ( a = 1 ) ( a = 2 ) ).
x = VALUE #( ( 1 ) ( 2 ) ).
x = VALUE #( ( 1 ) ).
x = VALUE #( ( sign = 'I' option = 'EQ' low = 1 ) ).
x = VALUE #( BASE x ( 1 ) ).
x = VALUE #( FOR y IN z ( y ) ).
x = VALUE #( a = 1 ( b = 2 ) ( b = 3 ) ).
x = VALUE #( t[ 1 ] OPTIONAL ).
x = VALUE #( t[ 1 ] OPTIONAL ).
x = VALUE #( t[ a = 1 b = 2 ] DEFAULT 1 ).
x = VALUE #( ( LINES OF a FROM 1 TO 2 ) ).
x = NEW ty( a = 1 b = 2 ).
x = NEW ty( ( 1 ) ( 2 ) ).
x = NEW i( 1 ).
x = VALUE ty( LET a = 1 IN b = a ).
me->one( VALUE #( a = 1 b = 2 ) ).
me->one( i_a = VALUE #( ( a = 1 ) ) ).
x = VALUE #( a = VALUE #( b = 1 ) ).
x = VALUE #(
  a = 1 ##NEEDED
).
`,
  },
  {
    title: "long lists have a line for each part",
    input: `x = VALUE #( ( id = 1 name = 'first name' ) ( id = 2 name = 'second name' ) ( id = 3 name = 'third' ) ).
x = VALUE #( ( id = 1 name = 'a long name here' description = 'an even longer description' ) ).
x = COND #(
  WHEN a = 1 THEN 2
  ELSE 3 ).
x = COND #( WHEN some_variable = 1 THEN another_variable WHEN b = 2 THEN c ELSE d ).
x = SWITCH #( a WHEN 1 THEN 2 WHEN 3 THEN 4 ).
x = REDUCE i( INIT s = 0 FOR w IN t NEXT s = s + w-id ).
x = CORRESPONDING #( a MAPPING b = c d = e ).
x = CORRESPONDING #( some_structure MAPPING first_component = second_component third = fourth ).
READ TABLE t INTO w WITH KEY a = 1 b = 2.
READ TABLE t INTO w WITH KEY a = 1
  b = 2.
READ TABLE t INTO w WITH KEY some_long_component = some_long_value another_component = another_value.
w = t[ some_long_component = some_long_value another_component = another_value ].
w = t[ a = 1
 b = 2 ].
me->one( some_object->some_method( 'a long literal in here' )->another_method( ) ).
me->one( |some text { a } and { b
  } more| ).
me->one( a = 1 b = me->two( EXPORTING c = 1 IMPORTING d = e ) ).
me->one( xsdbool( a = 1
  AND b = 2 ) ).
IF a = 1 AND me->one( a = 1
  b = 2 ) = 2
  AND c = 3.
ENDIF.
`,
    output: `x = VALUE #(
  ( id = 1 name = 'first name' )
  ( id = 2 name = 'second name' )
  ( id = 3 name = 'third' )
).
x = VALUE #(
  (
    id          = 1
    name        = 'a long name here'
    description = 'an even longer description'
  )
).
x = COND #( WHEN a = 1 THEN 2 ELSE 3 ).
x = COND #(
  WHEN some_variable = 1 THEN another_variable
  WHEN b = 2 THEN c
  ELSE d
).
x = SWITCH #( a WHEN 1 THEN 2 WHEN 3 THEN 4 ).
x = REDUCE i( INIT s = 0 FOR w IN t NEXT s = s + w-id ).
x = CORRESPONDING #( a MAPPING b = c d = e ).
x = CORRESPONDING #(
  some_structure
  MAPPING
    first_component = second_component
    third           = fourth
).
READ TABLE t INTO w WITH KEY a = 1 b = 2.
READ TABLE t INTO w WITH KEY a = 1 b = 2.
READ TABLE t INTO w
  WITH KEY
    some_long_component = some_long_value
    another_component   = another_value.
w = t[
  some_long_component = some_long_value
  another_component   = another_value
].
w = t[ a = 1 b = 2 ].
me->one(
  some_object->some_method( 'a long literal in here' )->another_method( )
).
me->one( |some text { a } and { b } more| ).
me->one(
  a = 1
  b = me->two(
    EXPORTING
      c = 1
    IMPORTING
      d = e
  )
).
me->one( xsdbool( a = 1 AND b = 2 ) ).
IF a = 1 AND me->one( a = 1 b = 2 ) = 2 AND c = 3.
ENDIF.
`,
  },
  {
    title: "line breaks in the source do not matter",
    input: `x =
  y.
IF iv_selection_mode = if_salv_c_selection_mode=>multiple
  AND a = b.
ENDIF.
IF iv_selection_mode = if_salv_c_selection_mode=>multiple AND ls_column-columnname = c_fieldname_selected OR abc = 2.
ENDIF.
IF a = 1 AND ( iv_selection_mode = if_salv_c_selection_mode=>multiple OR ls_column-columnname = c_fieldname_selected ) AND b = 2.
ENDIF.
SELECT a, b FROM t INTO TABLE @x WHERE a = 1.
SELECT a, b
  FROM t INTO TABLE @x.
SELECT tcode FROM ('TSTC') INTO TABLE lt_tcodes WHERE pgmna = sy-cprog AND cinfo = lc_report_tcode_hex ORDER BY tcode.
SELECT SINGLE some_long_field_name, another_long_field_name, a_third_long_field FROM some_table INTO @DATA(ls_result) WHERE a = 1.
REPLACE ALL OCCURRENCES OF cl_abap_char_utilities=>cr_lf IN ms_tag-body WITH cl_abap_char_utilities=>newline IGNORING CASE.
REPLACE ALL OCCURRENCES OF a
  IN b
  WITH c.
FIND FIRST OCCURRENCE OF REGEX \`filter=(.*)\` IN <lv_postdata> SUBMATCHES ms_list_settings-filter ms_list_settings-order.
CONCATENATE ls_comment-comment '' is_commit-body INTO ls_comment-comment SEPARATED BY cl_abap_char_utilities=>newline.
CONCATENATE 'a long literal for this' 'another long literal for this' 'and yet another long literal for this one here' variable INTO x.
CALL TRANSFORMATION id OPTIONS value_handling = 'accept_data_loss' initial_components = 'suppress' SOURCE XML lv_xml RESULT data = ls_data.
WHEN 'favorite' OR 'name' OR 'package' OR 'offline' OR 'host' OR 'write_protected' OR 'objects' OR 'files' OR 'size' OR 'error'.
lv_text = |some long text with { a_variable }, and more text| && |some long text with { a_variable }, and more text| && c.
lv_sum = some_long_variable_name * another_long_variable_name + some_long_variable_name * another_long_variable_name - c.
LOOP AT io_files->mt_entries ASSIGNING <ls_item_chk> WHERE k CP lv_pattern AND k <> <ls_item>-k AND
v <> zif_abapgit_definitions=>c_method-rm.
LOOP AT t
  INTO w
  WHERE a = 1.
READ TABLE it_columns_to_display ASSIGNING <ls_column_to_display> WITH KEY name = ls_column-columnname BINARY SEARCH.
CLASS zcl_foo DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC .
CLASS zcl_abapgit_some_long_name DEFINITION PUBLIC INHERITING FROM zcl_abapgit_another_long_name FINAL CREATE PUBLIC.
CATCH cx_sy_first_long_exception_name cx_sy_second_long_exception_name cx_sy_third_long_exception_name INTO lx_error.
ls_some_long_structure-some_long_component = zcl_some_class=>get_instance( )->read( iv_name = lv_name iv_text = lv_text ).
ls_a = zcl_some_class=>get( a_long_parameter = 'a long value here' )->read_it( iv_name = lv_name iv_text = lv_text ).
CALL FUNCTION 'ABAP4_CALL_TRANSACTION' DESTINATION 'NONE' STARTING NEW TASK 'ABAPGIT' EXPORTING
tcode = iv_tcode EXCEPTIONS communication_failure = 1 MESSAGE lv_msg OTHERS = 4.
CALL FUNCTION 'ABAP4_CALL_TRANSACTION'
  DESTINATION 'NONE'.
UPDATE zsome_table SET first_field = lv_first_value second_field = lv_second_value WHERE key_field = lv_key_value AND b = 2.
MESSAGE e001(zsome) WITH some_long_variable_name another_long_variable_name third_long_variable_name INTO lv_dummy.
SORT lt_status BY path ASCENDING
  filename ASCENDING.
DATA: a TYPE i, b TYPE i.
DATA: a TYPE i.
CLEAR: a,
  b.
CLEAR: some_long_variable_name_1, some_long_variable_name_2, some_long_variable_name_3.
IF a = 1 " comment
  AND b = 2.
ENDIF.
x = a " comment
  + b.
me->foo( a = 1 " c
  b = 2 ).
ASSIGN COMPONENT some_long_component_name OF STRUCTURE some_long_structure_name-component TO <some_long_field_symbol>.
AUTHORITY-CHECK OBJECT 'S_DEVELOP' ID 'DEVCLASS' FIELD lv_package ID 'OBJTYPE' DUMMY ID 'OBJNAME' DUMMY ID 'ACTVT' FIELD '02'.
MOVE a TO b.
SUBMIT zsome_report WITH p_first = lv_first WITH p_second = lv_second WITH p_third = lv_third_value
VIA JOB lv_name NUMBER lv_count AND RETURN.
DELETE ADJACENT DUPLICATES FROM tab COMPARING field+4(8).
`,
    output: `x = y.
IF iv_selection_mode = if_salv_c_selection_mode=>multiple AND a = b.
ENDIF.
IF iv_selection_mode = if_salv_c_selection_mode=>multiple
    AND ls_column-columnname = c_fieldname_selected
    OR abc = 2.
ENDIF.
IF a = 1
    AND (
      iv_selection_mode = if_salv_c_selection_mode=>multiple
      OR ls_column-columnname = c_fieldname_selected
    )
    AND b = 2.
ENDIF.
SELECT a, b FROM t INTO TABLE @x WHERE a = 1.
SELECT a, b FROM t INTO TABLE @x.
SELECT tcode
  FROM ('TSTC')
  INTO TABLE lt_tcodes
  WHERE pgmna = sy-cprog AND cinfo = lc_report_tcode_hex
  ORDER BY tcode.
SELECT SINGLE
    some_long_field_name,
    another_long_field_name,
    a_third_long_field
  FROM some_table
  INTO @DATA(ls_result)
  WHERE a = 1.
REPLACE ALL OCCURRENCES OF cl_abap_char_utilities=>cr_lf
  IN ms_tag-body
  WITH cl_abap_char_utilities=>newline
  IGNORING CASE.
REPLACE ALL OCCURRENCES OF a IN b WITH c.
FIND FIRST OCCURRENCE OF REGEX \`filter=(.*)\`
  IN <lv_postdata>
  SUBMATCHES ms_list_settings-filter ms_list_settings-order.
CONCATENATE ls_comment-comment '' is_commit-body
  INTO ls_comment-comment
  SEPARATED BY cl_abap_char_utilities=>newline.
CONCATENATE
    'a long literal for this'
    'another long literal for this'
    'and yet another long literal for this one here'
    variable
  INTO x.
CALL TRANSFORMATION id
  OPTIONS value_handling = 'accept_data_loss' initial_components = 'suppress'
  SOURCE XML lv_xml
  RESULT data = ls_data.
WHEN 'favorite'
    OR 'name'
    OR 'package'
    OR 'offline'
    OR 'host'
    OR 'write_protected'
    OR 'objects'
    OR 'files'
    OR 'size'
    OR 'error'.
lv_text = |some long text with { a_variable }, and more text|
  && |some long text with { a_variable }, and more text|
  && c.
lv_sum = some_long_variable_name * another_long_variable_name
  + some_long_variable_name * another_long_variable_name
  - c.
LOOP AT io_files->mt_entries ASSIGNING <ls_item_chk>
    WHERE k CP lv_pattern AND k <> <ls_item>-k AND v <> zif_abapgit_definitions=>c_method-rm.
LOOP AT t INTO w WHERE a = 1.
READ TABLE it_columns_to_display ASSIGNING <ls_column_to_display>
  WITH KEY name = ls_column-columnname
  BINARY SEARCH.
CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
CLASS zcl_abapgit_some_long_name DEFINITION
  PUBLIC
  INHERITING FROM zcl_abapgit_another_long_name
  FINAL
  CREATE PUBLIC.
CATCH
      cx_sy_first_long_exception_name
      cx_sy_second_long_exception_name
      cx_sy_third_long_exception_name
    INTO lx_error.
ls_some_long_structure-some_long_component = zcl_some_class=>get_instance( )->read(
  iv_name = lv_name
  iv_text = lv_text
).
ls_a = zcl_some_class=>get(
  a_long_parameter = 'a long value here'
)->read_it( iv_name = lv_name iv_text = lv_text ).
CALL FUNCTION 'ABAP4_CALL_TRANSACTION' DESTINATION 'NONE' STARTING NEW TASK 'ABAPGIT'
  EXPORTING
    tcode = iv_tcode
  EXCEPTIONS
    communication_failure = 1 MESSAGE lv_msg
    OTHERS                = 4.
CALL FUNCTION 'ABAP4_CALL_TRANSACTION' DESTINATION 'NONE'.
UPDATE zsome_table
  SET first_field = lv_first_value second_field = lv_second_value
  WHERE key_field = lv_key_value AND b = 2.
MESSAGE e001(zsome)
  WITH some_long_variable_name another_long_variable_name third_long_variable_name
  INTO lv_dummy.
SORT lt_status BY path ASCENDING filename ASCENDING.
DATA:
  a TYPE i,
  b TYPE i.
DATA: a TYPE i.
CLEAR: a, b.
CLEAR:
  some_long_variable_name_1,
  some_long_variable_name_2,
  some_long_variable_name_3.
IF a = 1 " comment
    AND b = 2.
ENDIF.
x = a " comment
  + b.
me->foo(
  a = 1 " c
  b = 2
).
ASSIGN COMPONENT some_long_component_name OF STRUCTURE some_long_structure_name-component
  TO <some_long_field_symbol>.
AUTHORITY-CHECK OBJECT 'S_DEVELOP'
  ID 'DEVCLASS' FIELD lv_package
  ID 'OBJTYPE' DUMMY
  ID 'OBJNAME' DUMMY
  ID 'ACTVT' FIELD '02'.
MOVE a TO b.
SUBMIT zsome_report
  WITH p_first = lv_first
  WITH p_second = lv_second
  WITH p_third = lv_third_value
  VIA JOB lv_name
  NUMBER lv_count
  AND RETURN.
DELETE ADJACENT DUPLICATES FROM tab COMPARING field+4(8).
`,
  },
  {
    title: "the lines of a statement are not in the column of its block",
    input: `FORM foo USING pv_first_long_parameter TYPE i pv_second_long_parameter TYPE i CHANGING cv_long TYPE i.
IF l_first_condition_name = l_second_value_name AND l_third_condition_name = l_fourth_value_name AND l_x = 1.
l_a = 1.
ELSEIF l_x = 1 AND ( l_first_condition_name = l_second_value_name OR l_third_condition_name = l_fourth_value_name ) AND l_y = 2.
l_a = 2.
ELSEIF lo_object->is_a_long_method_name( iv_first_long_parameter = lv_first iv_second_long_parameter
= lv_second ) = abap_true AND a = 2.
l_a = 3.
ENDIF.
IF a = 1 " comment
AND b = 2.
c = 1.
ENDIF.
IF a =  " comment
 1.
c = 1.
ENDIF.
WHILE l_first_condition_name + l_second_value_name + l_third_condition_name > l_fourth_value_name + l_first_condition_name.
c = 1.
ENDWHILE.
LOOP AT io_files->mt_entries ASSIGNING <ls_item_chk> WHERE ( a_long_component_name = lv_pattern OR k
<> <ls_item>-k ) AND ( v <> zif_abapgit_definitions=>c_method-rm OR some_long_component = lv_value ).
c = 1.
ENDLOOP.
CASE a.
WHEN 'favorite' OR 'name' OR 'package' OR 'offline' OR 'host' OR 'write_protected' OR 'objects' OR 'files' OR 'size' OR 'error'.
c = 1.
ENDCASE.
TRY.
c = 1.
CATCH cx_sy_first_long_exception_name cx_sy_second_long_exception_name cx_sy_third_long_exception_name INTO lx_error.
c = 1.
ENDTRY.
SELECT some_long_field_name, another_long_field_name, a_third_long_field FROM some_table WHERE a = 1 AND b = 2 INTO @ls_result.
c = 1.
ENDSELECT.
FIND FIRST OCCURRENCE OF REGEX \`filter=(.*)(.*)\` IN lv_text IGNORING CASE RESULTS lt_match SUBMATCHES lv_sub1 lv_sub2.
OPEN DATASET lv_a_long_file_name FOR INPUT IN TEXT MODE ENCODING DEFAULT WITH SMART LINEFEED
IGNORING CONVERSION ERRORS MESSAGE lv_msg.
ENDFORM.
`,
    output: `FORM foo
    USING
      pv_first_long_parameter  TYPE i
      pv_second_long_parameter TYPE i
    CHANGING
      cv_long TYPE i.
  IF l_first_condition_name = l_second_value_name
      AND l_third_condition_name = l_fourth_value_name
      AND l_x = 1.
    l_a = 1.
  ELSEIF l_x = 1
      AND (
        l_first_condition_name = l_second_value_name
        OR l_third_condition_name = l_fourth_value_name
      )
      AND l_y = 2.
    l_a = 2.
  ELSEIF lo_object->is_a_long_method_name(
    iv_first_long_parameter  = lv_first
    iv_second_long_parameter = lv_second
  ) = abap_true
      AND a = 2.
    l_a = 3.
  ENDIF.
  IF a = 1 " comment
      AND b = 2.
    c = 1.
  ENDIF.
  IF a = " comment
      1.
    c = 1.
  ENDIF.
  WHILE l_first_condition_name
      + l_second_value_name
      + l_third_condition_name > l_fourth_value_name + l_first_condition_name.
    c = 1.
  ENDWHILE.
  LOOP AT io_files->mt_entries ASSIGNING <ls_item_chk>
      WHERE ( a_long_component_name = lv_pattern OR k <> <ls_item>-k )
        AND ( v <> zif_abapgit_definitions=>c_method-rm OR some_long_component = lv_value ).
    c = 1.
  ENDLOOP.
  CASE a.
  WHEN 'favorite'
      OR 'name'
      OR 'package'
      OR 'offline'
      OR 'host'
      OR 'write_protected'
      OR 'objects'
      OR 'files'
      OR 'size'
      OR 'error'.
    c = 1.
  ENDCASE.
  TRY.
    c = 1.
  CATCH
        cx_sy_first_long_exception_name
        cx_sy_second_long_exception_name
        cx_sy_third_long_exception_name
      INTO lx_error.
    c = 1.
  ENDTRY.
  SELECT
        some_long_field_name,
        another_long_field_name,
        a_third_long_field
      FROM some_table
      WHERE a = 1 AND b = 2
      INTO @ls_result.
    c = 1.
  ENDSELECT.
  FIND FIRST OCCURRENCE OF REGEX \`filter=(.*)(.*)\`
    IN lv_text
    IGNORING CASE
    RESULTS lt_match
    SUBMATCHES lv_sub1 lv_sub2.
  OPEN DATASET lv_a_long_file_name
    FOR INPUT
    IN TEXT MODE
    ENCODING DEFAULT
    WITH SMART LINEFEED
    IGNORING CONVERSION ERRORS
    MESSAGE lv_msg.
ENDFORM.
`,
  },
  {
    title: "calls in string templates, the text is not split",
    input: `lv_text = |Name: { lo_reader->get_name( iv_id = lv_id iv_langu = sy-langu ) }|.
lv_text = |Name: { lo_reader->get_name( iv_id = lv_customer_id
 iv_langu = sy-langu iv_fallback = abap_true ) }, city: { lv_city }|.
lv_text = |Name: { lo_reader->get_name( iv_id = lv_customer_id
 iv_langu = sy-langu iv_fallback = abap_true )
 }, city: { lo_reader->get_city(
 iv_id = lv_customer_id iv_langu = sy-langu iv_fallback = abap_true ) }|.
`,
    output: `lv_text = |Name: { lo_reader->get_name( iv_id = lv_id iv_langu = sy-langu ) }|.
lv_text = |Name: { lo_reader->get_name(
  iv_id       = lv_customer_id
  iv_langu    = sy-langu
  iv_fallback = abap_true
) }, city: { lv_city }|.
lv_text = |Name: { lo_reader->get_name(
  iv_id       = lv_customer_id
  iv_langu    = sy-langu
  iv_fallback = abap_true
) }, city: { lo_reader->get_city(
  iv_id       = lv_customer_id
  iv_langu    = sy-langu
  iv_fallback = abap_true
) }|.
`,
  },
  {
    title: "columns of consecutive declarations and of parameters",
    input: `CLASS zcl_foo DEFINITION PUBLIC.
PUBLIC SECTION.
CONSTANTS c_a TYPE i VALUE 1.
CONSTANTS c_longer TYPE string VALUE \`x\`.
CONSTANTS c_none VALUE 'X'.
DATA id TYPE i VALUE 1.
DATA price LIKE sy-subrc VALUE 2 READ-ONLY.
CLASS-DATA go_x TYPE REF TO zcl_foo.
CLASS-DATA go_longer TYPE i.
TYPES ty TYPE i.
TYPES: ty_longer TYPE c LENGTH 10.
TYPES ty_t TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
TYPES BEGIN OF ty_s.
TYPES a TYPE i.
TYPES longer TYPE i.
TYPES END OF ty_s.
TYPES ty_z TYPE i.
METHODS read IMPORTING id TYPE i !price TYPE string OPTIONAL VALUE(description) TYPE string DEFAULT
'a' type LIKE sy-subrc PREFERRED PARAMETER type EXPORTING ev TYPE i ev_long TYPE i RAISING cx_a cx_longer.
METHODS: a IMPORTING VALUE(type) TYPE i REFERENCE(b) TYPE i c TYPE string OPTIONAL dddd TYPE i, longer IMPORTING a TYPE i.
METHODS short IMPORTING a TYPE i bcd TYPE i.
METHODS c IMPORTING aaaaa TYPE i " comment
 b TYPE i
 " other
 cc TYPE i dddddddddddddddddddddd TYPE i.
EVENTS foo EXPORTING VALUE(a_long_parameter) TYPE i VALUE(b) TYPE string VALUE(c) TYPE i.
ENDCLASS.
FORM foo TABLES pt STRUCTURE type pt_long LIKE lt_tab USING pv_a TYPE i pv_long TYPE string pv_b
CHANGING cv TYPE i VALUE(cv_long) TYPE i.
DATA: a TYPE i, data TYPE i, longer TYPE i.
DATA b TYPE i.

DATA longer TYPE i.
STATICS s TYPE i.
STATICS s_long TYPE i.
FIELD-SYMBOLS <a> TYPE i.
FIELD-SYMBOLS <long> TYPE any.
a = 1.
DATA c TYPE i. " one
DATA cc TYPE string. " two
ENDFORM.
`,
    output: `CLASS zcl_foo DEFINITION PUBLIC.
PUBLIC SECTION.
  CONSTANTS c_a      TYPE i      VALUE 1.
  CONSTANTS c_longer TYPE string VALUE \`x\`.
  CONSTANTS c_none               VALUE 'X'.
  DATA id    TYPE i        VALUE 1.
  DATA price LIKE sy-subrc VALUE 2 READ-ONLY.
  CLASS-DATA go_x      TYPE REF TO zcl_foo.
  CLASS-DATA go_longer TYPE i.
  TYPES ty         TYPE i.
  TYPES: ty_longer TYPE c LENGTH 10.
  TYPES ty_t       TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES BEGIN OF ty_s.
    TYPES a      TYPE i.
    TYPES longer TYPE i.
  TYPES END OF ty_s.
  TYPES ty_z TYPE i.
  METHODS read
    IMPORTING
      id                 TYPE i
      !price             TYPE string OPTIONAL
      VALUE(description) TYPE string DEFAULT 'a'
      type               LIKE sy-subrc
      PREFERRED PARAMETER type
    EXPORTING
      ev      TYPE i
      ev_long TYPE i
    RAISING
      cx_a
      cx_longer.
  METHODS:
    a
      IMPORTING
        VALUE(type)  TYPE i
        REFERENCE(b) TYPE i
        c            TYPE string OPTIONAL
        dddd         TYPE i,
    longer IMPORTING a TYPE i.
  METHODS short IMPORTING a TYPE i bcd TYPE i.
  METHODS c
    IMPORTING
      aaaaa TYPE i " comment
      b     TYPE i
      " other
      cc                     TYPE i
      dddddddddddddddddddddd TYPE i.
  EVENTS foo
    EXPORTING
      VALUE(a_long_parameter) TYPE i
      VALUE(b)                TYPE string
      VALUE(c)                TYPE i.
ENDCLASS.
FORM foo
    TABLES
      pt STRUCTURE type
      pt_long LIKE lt_tab
    USING
      pv_a    TYPE i
      pv_long TYPE string
      pv_b
    CHANGING
      cv             TYPE i
      VALUE(cv_long) TYPE i.
  DATA:
    a      TYPE i,
    data   TYPE i,
    longer TYPE i.
  DATA b TYPE i.

  DATA longer TYPE i.
  STATICS s      TYPE i.
  STATICS s_long TYPE i.
  FIELD-SYMBOLS <a>    TYPE i.
  FIELD-SYMBOLS <long> TYPE any.
  a = 1.
  DATA c  TYPE i.      " one
  DATA cc TYPE string. " two
ENDFORM.
`,
  },
  {
    title: "long declarations and parameters",
    input: `CLASS zcl_foo DEFINITION PUBLIC.
PUBLIC SECTION.
TYPES t_items TYPE STANDARD TABLE OF zshop_order_item WITH NON-UNIQUE DEFAULT KEY WITH UNIQUE HASHED
KEY by_id COMPONENTS id WITH NON-UNIQUE SORTED KEY by_name COMPONENTS first_name last_name.
TYPES: t_items2 TYPE STANDARD TABLE OF zshop_order_item_type WITH DEFAULT KEY WITH UNIQUE KEY bb COMPONENTS id.
TYPES t_short TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
TYPES t_long_key TYPE SORTED TABLE OF zshop_order_item WITH UNIQUE KEY first_component
second_component third_component fourth_component INITIAL SIZE 10.
TYPES: BEGIN OF ty_s, a TYPE i, t_items TYPE STANDARD TABLE OF zshop_order_item WITH NON-UNIQUE
DEFAULT KEY WITH UNIQUE HASHED KEY by_id COMPONENTS id, longer TYPE i, END OF ty_s.
CONSTANTS c_a_constant_with_a_long_name TYPE zcl_some_class=>ty_a_type_with_a_long_name VALUE zcl_some_class=>c_a_constant.
DATA mv_an_attribute_with_a_long_name TYPE zcl_some_class=>ty_a_type_with_a_long_name VALUE IS INITIAL READ-ONLY.
METHODS read IMPORTING i_first_parameter_name TYPE zshop_order=>t_a_type_with_a_long_name DEFAULT
zshop_order=>a_default_with_a_long_name i_b TYPE i VALUE(i_second_parameter_name) TYPE
zshop_order=>t_a_type_with_a_long_name_that_is_longer_still OPTIONAL PREFERRED PARAMETER i_b.
EVENTS e EXPORTING VALUE(i_second_parameter_name) TYPE zshop_order=>t_a_type_with_a_long_name_that_is_longer_still OPTIONAL VALUE(b) TYPE i.
ENDCLASS.
DATA value TYPE i " comment
VALUE 1.
DATA read TYPE i.
CONCATENATE: 'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy' lv_text INTO lv_name SEPARATED BY space_long_nm.
`,
    output: `CLASS zcl_foo DEFINITION PUBLIC.
PUBLIC SECTION.
  TYPES t_items TYPE STANDARD TABLE OF zshop_order_item
    WITH NON-UNIQUE DEFAULT KEY
    WITH UNIQUE HASHED KEY by_id COMPONENTS id
    WITH NON-UNIQUE SORTED KEY by_name COMPONENTS first_name last_name.
  TYPES: t_items2 TYPE STANDARD TABLE OF zshop_order_item_type
    WITH DEFAULT KEY
    WITH UNIQUE KEY bb COMPONENTS id.
  TYPES t_short TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  TYPES t_long_key TYPE SORTED TABLE OF zshop_order_item
    WITH UNIQUE KEY
      first_component
      second_component
      third_component
      fourth_component
    INITIAL SIZE 10.
  TYPES:
    BEGIN OF ty_s,
      a TYPE i,
      t_items TYPE STANDARD TABLE OF zshop_order_item
        WITH NON-UNIQUE DEFAULT KEY
        WITH UNIQUE HASHED KEY by_id COMPONENTS id,
      longer TYPE i,
    END OF ty_s.
  CONSTANTS c_a_constant_with_a_long_name TYPE zcl_some_class=>ty_a_type_with_a_long_name
    VALUE zcl_some_class=>c_a_constant.
  DATA mv_an_attribute_with_a_long_name TYPE zcl_some_class=>ty_a_type_with_a_long_name
    VALUE IS INITIAL
    READ-ONLY.
  METHODS read
    IMPORTING
      i_first_parameter_name TYPE zshop_order=>t_a_type_with_a_long_name
        DEFAULT zshop_order=>a_default_with_a_long_name
      i_b TYPE i
      VALUE(i_second_parameter_name) TYPE zshop_order=>t_a_type_with_a_long_name_that_is_longer_still
        OPTIONAL
      PREFERRED PARAMETER i_b.
  EVENTS e
    EXPORTING
      VALUE(i_second_parameter_name) TYPE zshop_order=>t_a_type_with_a_long_name_that_is_longer_still
        OPTIONAL
      VALUE(b) TYPE i.
ENDCLASS.
DATA value TYPE i " comment
  VALUE 1.
DATA read TYPE i.
CONCATENATE: 'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy' lv_text
  INTO lv_name
  SEPARATED BY space_long_nm.
`,
  },
  {
    title: "the columns do not make a line too long",
    input: `DATA l_items TYPE SORTED TABLE OF zshop_order_item_type WITH UNIQUE KEY first_name second_nm.
DATA l_a_much_longer_variable_name TYPE i.
DATA l_b TYPE string.

DATA l_items TYPE SORTED TABLE OF zshop_order_item_type WITH UNIQUE KEY first_name second_nm.
DATA l_items_2 TYPE SORTED TABLE OF zshop_order_item_type WITH UNIQUE KEY first_name second_nm.
DATA l_a_very_much_longer_variable TYPE SORTED TABLE OF zshop_order_item WITH UNIQUE KEY first_name.
DATA l_b TYPE string.

lo_object->foo( iv_a = lv_some_long_variable_name_here && lv_another_long_variable_name_here
iv_a_much_longer_parameter_name = 1 iv_b = 2 ).
foo( iv_a = 'a literal that can not be split, so the line is longer than others, but not too long'
iv_a_much_longer_parameter_name = 1 iv_b = 2 ).
DATA l_items TYPE SORTED TABLE OF i. " a comment that is long, it does not count for the length of the line
DATA l_a_much_longer_variable_name TYPE i.
CLASS zcl_foo DEFINITION.
PUBLIC SECTION.
METHODS read IMPORTING iv_a TYPE zshop_order=>t_a_type_with_name DEFAULT zshop_order=>a_default_name
iv_a_much_longer_parameter_name TYPE i iv_b TYPE i.
ENDCLASS.
`,
    output: `DATA l_items TYPE SORTED TABLE OF zshop_order_item_type
  WITH UNIQUE KEY first_name second_nm.
DATA l_a_much_longer_variable_name TYPE i.
DATA l_b                           TYPE string.

DATA l_items TYPE SORTED TABLE OF zshop_order_item_type
  WITH UNIQUE KEY first_name second_nm.
DATA l_items_2 TYPE SORTED TABLE OF zshop_order_item_type
  WITH UNIQUE KEY first_name second_nm.
DATA l_a_very_much_longer_variable TYPE SORTED TABLE OF zshop_order_item WITH UNIQUE KEY first_name.
DATA l_b                           TYPE string.

lo_object->foo(
  iv_a = lv_some_long_variable_name_here
    && lv_another_long_variable_name_here
  iv_a_much_longer_parameter_name = 1
  iv_b                            = 2
).
foo(
  iv_a                            = 'a literal that can not be split, so the line is longer than others, but not too long'
  iv_a_much_longer_parameter_name = 1
  iv_b                            = 2
).
DATA l_items                       TYPE SORTED TABLE OF i. " a comment that is long, it does not count for the length of the line
DATA l_a_much_longer_variable_name TYPE i.
CLASS zcl_foo DEFINITION.
PUBLIC SECTION.
  METHODS read
    IMPORTING
      iv_a TYPE zshop_order=>t_a_type_with_name
        DEFAULT zshop_order=>a_default_name
      iv_a_much_longer_parameter_name TYPE i
      iv_b                            TYPE i.
ENDCLASS.
`,
  },
  {
    title: "columns of values",
    input: `CONSTANTS: a TYPE i VALUE 1, longer TYPE string VALUE \`x\`, " c
b VALUE 'X', cc TYPE c LENGTH 10 VALUE IS INITIAL,
" comment
value TYPE i VALUE 2,
d TYPE standard table of i with default key value is initial,
ee VALUE 1 TYPE i.
CONSTANTS: BEGIN OF c, one TYPE string VALUE \`1\`, three TYPE i VALUE 3, BEGIN OF sub, x TYPE i VALUE 1, END OF sub, END OF c.
CONSTANTS lone TYPE i VALUE 1.
CONSTANTS lonely TYPE string VALUE \`1\`.
TYPES: BEGIN OF ENUM e, a VALUE IS INITIAL, bbb VALUE 1, c, END OF ENUM e.
DATA: a TYPE i VALUE 1, bcd TYPE i, ef TYPE c VALUE 'a' LENGTH 1, g type c length 2 value 'ab'.
TYPES: BEGIN OF ENUM e, a VALUE IS INITIAL, bbb VALUE 1, c,
 END OF ENUM e.
CONSTANTS: BEGIN OF c, one TYPE string VALUE \`1\`, three TYPE i VALUE 3, BEGIN OF sub, x TYPE i VALUE 1, yy VALUE 'a', END OF sub, 
END OF c.
CONSTANTS: BEGIN OF ENUM_like,
a value 1, " foo
bb value 2, " b
long TYPE i,
END OF ENUM_like.
CLASS lcl DEFINITION.
PUBLIC SECTION.
CLASS-DATA: a TYPE i VALUE 1 READ-ONLY, bbb TYPE string value \`a\`,
c TYPE i value 3.
ENDCLASS.
`,
    output: `CONSTANTS:
  a      TYPE i           VALUE 1,
  longer TYPE string      VALUE \`x\`, " c
  b                       VALUE 'X',
  cc     TYPE c LENGTH 10 VALUE IS INITIAL,
  " comment
  value TYPE i                                    VALUE 2,
  d     TYPE STANDARD TABLE OF i WITH DEFAULT KEY VALUE IS INITIAL,
  ee VALUE 1 TYPE i.
CONSTANTS:
  BEGIN OF c,
    one   TYPE string VALUE \`1\`,
    three TYPE i      VALUE 3,
    BEGIN OF sub,
      x TYPE i VALUE 1,
    END OF sub,
  END OF c.
CONSTANTS lone   TYPE i      VALUE 1.
CONSTANTS lonely TYPE string VALUE \`1\`.
TYPES:
  BEGIN OF ENUM e,
    a   VALUE IS INITIAL,
    bbb VALUE 1,
    c,
  END OF ENUM e.
DATA:
  a   TYPE i VALUE 1,
  bcd TYPE i,
  ef  TYPE c          VALUE 'a' LENGTH 1,
  g   TYPE c LENGTH 2 VALUE 'ab'.
TYPES:
  BEGIN OF ENUM e,
    a   VALUE IS INITIAL,
    bbb VALUE 1,
    c,
  END OF ENUM e.
CONSTANTS:
  BEGIN OF c,
    one   TYPE string VALUE \`1\`,
    three TYPE i      VALUE 3,
    BEGIN OF sub,
      x  TYPE i VALUE 1,
      yy        VALUE 'a',
    END OF sub,
  END OF c.
CONSTANTS:
  BEGIN OF enum_like,
    a  VALUE 1, " foo
    bb VALUE 2, " b
    long TYPE i,
  END OF enum_like.
CLASS lcl DEFINITION.
PUBLIC SECTION.
  CLASS-DATA:
    a   TYPE i      VALUE 1 READ-ONLY,
    bbb TYPE string VALUE \`a\`,
    c   TYPE i      VALUE 3.
ENDCLASS.
`,
  },
  {
    title: "columns of arguments and components",
    input: `x = VALUE #( a = 1 " one
longer = 2 " two
sub = VALUE #( z = 1
 zzz = 2 )
b = 3 bbb = 4
" comment
ccccc = 5

d = 6 ).
foo( EXPORTING a = 1
  bcd = 2 IMPORTING e_text = x e = y
  EXCEPTIONS not_found = 1 OTHERS = 2 ).
CALL FUNCTION 'X' EXPORTING a = 1
  bcd = 2 EXCEPTIONS not_found = 1 OTHERS = 2.
READ TABLE t INTO w WITH KEY a = 1
bbb = 2.
w = t[ a = 1
bbb = 2 ].
LOOP AT t INTO w GROUP BY ( a = w-a
size = GROUP SIZE idx = GROUP INDEX ) INTO g.
ENDLOOP.
z = CORRESPONDING #( w MAPPING a = b
ccc = d DEFAULT 1 ( sub = sub2 MAPPING x = y long = z ) f = g EXCEPT q ).
r = REDUCE #( INIT s = 0
FOR x IN y NEXT s = s + 1 longer = 2 ).
v = VALUE #( ( a = 1 bb = 2 )
( aaa = 1 b = 2 ) ).
a = 1.
bbbb = 2. " foo   
" foo   
CREATE OBJECT o EXPORTING a = 1
bbb = 2.
`,
    output: `x = VALUE #(
  a      = 1 " one
  longer = 2 " two
  sub    = VALUE #( z = 1 zzz = 2 )
  b      = 3
  bbb    = 4
  " comment
  ccccc = 5
  d     = 6
).
foo(
  EXPORTING
    a   = 1
    bcd = 2
  IMPORTING
    e_text = x
    e      = y
  EXCEPTIONS
    not_found = 1
    OTHERS    = 2
).
CALL FUNCTION 'X'
  EXPORTING
    a   = 1
    bcd = 2
  EXCEPTIONS
    not_found = 1
    OTHERS    = 2.
READ TABLE t INTO w WITH KEY a = 1 bbb = 2.
w = t[ a = 1 bbb = 2 ].
LOOP AT t INTO w GROUP BY ( a = w-a size = GROUP SIZE idx = GROUP INDEX ) INTO g.
ENDLOOP.
z = CORRESPONDING #(
  w
  MAPPING
    a   = b
    ccc = d DEFAULT 1
    ( sub = sub2 MAPPING x = y long = z )
    f = g
  EXCEPT q
).
r = REDUCE #( INIT s = 0 FOR x IN y NEXT s = s + 1 longer = 2 ).
v = VALUE #( ( a = 1 bb = 2 ) ( aaa = 1 b = 2 ) ).
a = 1.
bbbb = 2. " foo
" foo
CREATE OBJECT o EXPORTING a = 1 bbb = 2.
`,
  },
  {
    title: "columns",
    input: `TYPES BEGIN OF ty. " open
TYPES a TYPE i. " one
TYPES longer LIKE b. " two
INCLUDE TYPE x.
TYPES type TYPE i.
TYPES END OF ty. " close
DATA x TYPE i. " x
DATA longer TYPE i.
DATA: a TYPE i, " a
longer TYPE string,   " longer
" comment
b(10) TYPE c, BEGIN OF sub, c TYPE i, dd TYPE i, END OF sub, e(3).
FIELD-SYMBOLS: <a> TYPE i,
  <bcd> TYPE i.
IF a = 1. " if
foo( ). " one
foobar( ). " two

bar( ).      " three
ENDIF. " end
baz( ). " baz
`,
    output: `TYPES BEGIN OF ty. " open
  TYPES a      TYPE i. " one
  TYPES longer LIKE b. " two
  INCLUDE TYPE x.
  TYPES type TYPE i.
TYPES END OF ty. " close
DATA x      TYPE i. " x
DATA longer TYPE i.
DATA:
  a      TYPE i,      " a
  longer TYPE string, " longer
  " comment
  b(10) TYPE c,
  BEGIN OF sub,
    c  TYPE i,
    dd TYPE i,
  END OF sub,
  e(3).
FIELD-SYMBOLS:
  <a>   TYPE i,
  <bcd> TYPE i.
IF a = 1. " if
  foo( ).    " one
  foobar( ). " two

  bar( ). " three
ENDIF. " end
baz( ). " baz
`,
  },
  {
    title: "all blocks are indented, sections and branches are not",
    input: `CLASS LCL DEFINITION.
PUBLIC SECTION.
METHODS foo.
PRIVATE SECTION.
DATA a TYPE i.
ENDCLASS.
CLASS LCL IMPLEMENTATION.
METHOD FOO.
ENDMETHOD.
ENDCLASS.
ON CHANGE OF a.
foo( ).
ENDON.
PROVIDE FIELDS a FROM b INTO c VALID d BOUNDS e AND f BETWEEN g AND h.
foo( ).
ENDPROVIDE.
ENHANCEMENT 1 zfoo.
foo( ).
ENDENHANCEMENT.
ENHANCEMENT-SECTION a SPOTS b.
foo( ).
END-ENHANCEMENT-SECTION.
SELECTION-SCREEN BEGIN OF BLOCK a.
PARAMETERS p TYPE i.
SELECTION-SCREEN END OF BLOCK a.
WITH +a AS ( SELECT a FROM t ) SELECT a FROM +a INTO @x.
foo( ).
ENDWITH.
`,
    output: `CLASS lcl DEFINITION.
PUBLIC SECTION.
  METHODS foo.
PRIVATE SECTION.
  DATA a TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.
ON CHANGE OF a.
  foo( ).
ENDON.
PROVIDE FIELDS a FROM b INTO c VALID d BOUNDS e AND f BETWEEN g AND h.
  foo( ).
ENDPROVIDE.
ENHANCEMENT 1 zfoo.
  foo( ).
ENDENHANCEMENT.
ENHANCEMENT-SECTION a SPOTS b.
  foo( ).
END-ENHANCEMENT-SECTION.
SELECTION-SCREEN BEGIN OF BLOCK a.
  PARAMETERS p TYPE i.
SELECTION-SCREEN END OF BLOCK a.
WITH +a AS ( SELECT a FROM t ) SELECT a FROM +a INTO @x.
  foo( ).
ENDWITH.
`,
  },
  {
    title: "keywords that are names for the parser",
    input: `call function 'X' exceptions others = 1.
loop at screen.
modify screen.
endloop.
x = text-001.
Text-foo = Y.
`,
    output: `CALL FUNCTION 'X' EXCEPTIONS OTHERS = 1.
LOOP AT SCREEN.
  MODIFY SCREEN.
ENDLOOP.
x = TEXT-001.
text-foo = y.
`,
  },
  {
    title: "comments that start with *",
    input: `*&---*
* report
FORM foo.
IF a = 1.
*  b = 2.
*!no doc
*#EC no pseudo comment
***
DATA: b TYPE i,
*     c TYPE i,
      d TYPE i.
foo( a = 1
* second
     b = 2 ).
ENDIF.
ENDFORM.
`,
    output: `"&---*
" report
FORM foo.
  IF a = 1.
    "  b = 2.
    " !no doc
    " #EC no pseudo comment
    "**
    DATA:
      b TYPE i,
      "     c TYPE i,
      d TYPE i.
    foo(
      a = 1
      " second
      b = 2
    ).
  ENDIF.
ENDFORM.
`,
  },
];

const good = [
  "CLEAR: a, b.\n",
  "METHODS foo IMPORTING a TYPE i.\n",
  "CALL FUNCTION 'FOO' EXPORTING a = 1.\n",
  "SELECT a b FROM tab INTO TABLE tab WHERE a = 1 AND b = 2.\n",
  "IF a = 1 AND ( b = 2 OR c = 3 ).\nENDIF.\n",
  "a = b+1(2).\n",
  "a = |x   { b }   y| && `   ` && 'a   b'. \" comment   with   blanks\n",
  // comments of tools
  "FORM foo.\n*\"*\"Local Interface:\n*{   INSERT\n  a = 1.\n*}   INSERT\n*$*$-Start: (1)\nENDFORM.\n",
  "DEFINE foo.\n* comment\n  a = 1.\nEND-OF-DEFINITION.\n",
  "EXEC SQL.\n  SELECT   a   FROM b\nENDEXEC.\n",
  // a comment in front of WHEN is about the block or about the next WHEN
  "CASE a.\nWHEN 1.\n\" two\nWHEN 2.\n  foo( ).\n  \" foo\nWHEN 3.\nENDCASE.\n",
  "CASE a.\nWHEN 1.\n  CASE TYPE OF b.\n  WHEN TYPE cl.\n    TRY.\n      foo( ).\n    CLEANUP.\n      foo( ).\n    ENDTRY.\n  ENDCASE.\nENDCASE.\nfoo( ).\n",
];

const bad: {abap: string, row: number, col: number, message: string}[] = [
  {abap: "a   = 1.\n", row: 1, col: 5, message: `Use one blank in front of "="`},
  {abap: "a = 1 .\n", row: 1, col: 7, message: `Use no blanks in front of "."`},
  {abap: "a =\t1.\n", row: 1, col: 5, message: `Use one blank in front of "1"`},
  {abap: "write a.\n", row: 1, col: 1, message: `Write "write" as "WRITE"`},
  {abap: "  a = 1.\n", row: 1, col: 3, message: `Indent "a" to column 1`},
  {abap: "a = 1. b = 2.\n", row: 1, col: 8, message: `Start a new line at "b"`},
  {abap: "WHILE a = 1 \" c\n  AND b = 2.\nENDWHILE.\n", row: 2, col: 3, message: `Indent "AND" to column 5`},
  {abap: "a = 1.  \" foo\n", row: 1, col: 9, message: `Use one blank in front of the comment, or more to align it with the lines around it`},
  {abap: "foo( EXPORTING a = 1 IMPORTING b = c ).\n", row: 1, col: 6, message: `Start a new line at "EXPORTING"`},
  {abap: "foo(\n  a = 1\n).\n", row: 2, col: 3, message: `Use one blank in front of "a"`},
  {abap: "METHOD a.\nENDMETHOD.\nMETHOD b.\nENDMETHOD.\n", row: 2, col: 11, message: `Use one empty line between methods`},
  {abap: "foo(\n  a = 1 \" b\n  bc = 2\n).\n", row: 2, col: 5, message: `Align "=" with the lines around it`},
  {abap: "a = 1. \" foo   \n", row: 1, col: 13, message: `End the file with one line break`},
  {abap: "  \" foo\na = 1.\n", row: 1, col: 3, message: `Indent the comment to column 1`},
  {abap: "a = 1.  \nb = 1.\n", row: 1, col: 7, message: `Remove the blanks at the end of the line`},
  {abap: "a = 1.\n\n\nb = 1.\n", row: 3, col: 1, message: `Use at most one empty line, and none at the start`},
  {abap: "a = 1.", row: 1, col: 7, message: `End the file with one line break`},
];

describe("Rule: block_indentation, full format", () => {

  for (const test of fixes) {
    it("fix, " + test.title, () => {
      const rule = new BlockIndentation();
      rule.setConfig(full);
      // one run of the quick fixes is enough
      testRuleFixAll(test.input, test.output, rule, undefined, undefined, 1);
      expect(findIssues(test.output).length).to.equal(0);
    });
  }

  for (const abap of good) {
    it("no issues, " + JSON.stringify(abap), () => {
      expect(findIssues(abap).map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  for (const test of bad) {
    it("issue, " + JSON.stringify(test.abap), () => {
      const issues = findIssues(test.abap);
      expect(issues.map(i => i.getMessage())).to.deep.equal([test.message]);
      expect(issues[0].getStart().getRow()).to.equal(test.row);
      expect(issues[0].getStart().getCol()).to.equal(test.col);
      expect(issues[0].getDefaultFix()).to.not.equal(undefined);
    });
  }

  it("the same result if the source is on one line", () => {
    const fix = (abap: string) => {
      const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
      const rule = new BlockIndentation();
      rule.setConfig(full);
      for (const issue of [...rule.initialize(reg).run(reg.getFirstObject()!)].reverse()) {
        applyEditSingle(reg, issue.getDefaultFix()!);
      }
      return reg.getFirstObject()!.getFiles()[0].getRaw();
    };
    for (const test of fixes.filter(f => /["*#]|\n\r?\n|DEFINE|EXEC SQL/.test(f.output) === false)) {
      expect(fix(test.input.replace(/\s*\n\s*/g, " "))).to.equal(test.output);
    }
  });

  it("the columns do not make a line longer than ABAP allows", () => {
    const literal = "'" + "x".repeat(215) + "'";
    const rule = new BlockIndentation();
    rule.setConfig(full);
    testRuleFixAll(`CONSTANTS c TYPE string VALUE ${literal}.
CONSTANTS c_a_much_longer_constant_nam TYPE string VALUE 'a'.
foo( a = ${literal} a_much_longer_parameter_name_xxxxxxxxxxxxxx = 1 b = 2 ).
`, `CONSTANTS c TYPE string
  VALUE ${literal}.
CONSTANTS c_a_much_longer_constant_nam TYPE string VALUE 'a'.
foo(
  a = ${literal}
  a_much_longer_parameter_name_xxxxxxxxxxxxxx = 1
  b                                           = 2
).
`, rule, undefined, undefined, 1);
  });

  it("off by default", () => {
    for (const test of bad) {
      expect(findIssues(test.abap, new BlockIndentationConf()).length).to.equal(0);
    }
  });

  it("a carriage return in a literal is not changed", () => {
    expect(findIssues("a   = |\r|.\n").length).to.equal(0);
  });

  it("no crash if the text is not ABAP", () => {
    expect(() => findIssues(" : \"\"}\nENDFORM.")).to.not.throw();
  });

});
