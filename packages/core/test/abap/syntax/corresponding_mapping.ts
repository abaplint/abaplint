import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
TYPES: BEGIN OF ty_s,
         k TYPE c LENGTH 2,
         n TYPE i,
       END OF ty_s.
TYPES: BEGIN OF ty_c,
         a    TYPE c LENGTH 2,
         b    TYPE i,
         so   TYPE c LENGTH 2,
         s    TYPE ty_s,
         r    TYPE REF TO ty_s,
         t    TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY,
         strs TYPE STANDARD TABLE OF string WITH EMPTY KEY,
         v    TYPE zvoided,
       END OF ty_c.
TYPES: BEGIN OF ty_d,
         a  TYPE c LENGTH 2,
         b  TYPE i,
         to TYPE c LENGTH 2,
         s  TYPE ty_s,
         u  TYPE SORTED TABLE OF ty_s WITH UNIQUE KEY k,
         v  TYPE zvoided,
       END OF ty_d.
TYPES: BEGIN OF ty_g,
         ga TYPE c LENGTH 2,
         gn TYPE i,
       END OF ty_g.
TYPES BEGIN OF ty_i.
TYPES x TYPE i.
INCLUDE TYPE ty_g AS grp.
INCLUDE TYPE ty_g AS grx RENAMING WITH SUFFIX x.
TYPES END OF ty_i.
TYPES: BEGIN OF ty_w,
         la TYPE c LENGTH 2,
         lb TYPE c LENGTH 2,
         ls TYPE ty_s,
       END OF ty_w.
TYPES: BEGIN OF ty_names,
         q1 TYPE c LENGTH 2,
         q2 TYPE i,
       END OF ty_names.
TYPES: BEGIN OF ty_row,
         a TYPE c LENGTH 2,
         b TYPE i,
       END OF ty_row.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING p TYPE ty_d.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
DATA c TYPE ty_c.
DATA d TYPE ty_d.
DATA g TYPE ty_i.
DATA c2 TYPE c LENGTH 2.
DATA ct TYPE STANDARD TABLE OF ty_c WITH EMPTY KEY.
DATA dt TYPE STANDARD TABLE OF ty_d WITH EMPTY KEY.
DATA hd TYPE STANDARD TABLE OF ty_c WITH HEADER LINE.
DATA rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA names TYPE STANDARD TABLE OF ty_names WITH EMPTY KEY.
DATA strs TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA w TYPE HASHED TABLE OF ty_w WITH UNIQUE KEY la.
DATA hs TYPE HASHED TABLE OF ty_s-k WITH UNIQUE KEY table_line.
DATA void TYPE zvoided.
DATA voids TYPE STANDARD TABLE OF zvoided WITH EMPTY KEY.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <st> TYPE STANDARD TABLE.

START-OF-SELECTION.
`;

const target = (name: string) => `component "${name}" not found in the target`;
const source = (name: string) => `component "${name}" not found in the source`;
const twice = (name: string) => `the component "${name}" is specified more than once`;
const notStructured = (name: string) => `"${name}" is not a structure or an internal table`;
const EXCEPT_ALL = "EXCEPT is only possible when the target is structured";

const errors: [string, string][] = [
  // components of the target
  ["d = CORRESPONDING #( c MAPPING zz = a ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING so = a ).", target("so")],
  ["d = CORRESPONDING #( c MAPPING zz = DEFAULT 1 ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING zz = t DISCARDING DUPLICATES ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING table_line = a ).", target("table_line")],
  ["d = CORRESPONDING #( c EXCEPT zz ).", target("zz")],
  ["d = CORRESPONDING #( c EXCEPT so ).", target("so")],
  ["d = CORRESPONDING #( c MAPPING a = so EXCEPT zz ).", target("zz")],
  ["d = CORRESPONDING #( BASE ( d ) c MAPPING zz = a ).", target("zz")],
  ["d = CORRESPONDING #( EXACT c MAPPING zz = a ).", target("zz")],
  ["d = CORRESPONDING #( void MAPPING zz = a ).", target("zz")],
  ["dt = CORRESPONDING #( ct MAPPING zz = a ).", target("zz")],
  ["dt = CORRESPONDING #( ct EXCEPT so ).", target("so")],
  ["DATA(y) = CORRESPONDING ty_d( c EXCEPT zz ).", target("zz")],
  ["lcl=>run( CORRESPONDING #( c MAPPING zz = so ) ).", target("zz")],
  ["APPEND CORRESPONDING #( c MAPPING zz = a ) TO dt.", target("zz")],
  ["dt = VALUE #( ( CORRESPONDING #( c MAPPING zz = a ) ) ).", target("zz")],
  ["d = CORRESPONDING #( ct EXCEPT zz ).", target("zz")],
  ["d = CORRESPONDING #( <any> EXCEPT zz ).", target("zz")],

  // components of the source
  ["d = CORRESPONDING #( c MAPPING a = zz ).", source("zz")],
  ["d = CORRESPONDING #( c MAPPING a = to ).", source("to")],
  ["d = CORRESPONDING #( c MAPPING a = zz DEFAULT 'AB' ).", source("zz")],
  ["d = CORRESPONDING #( c MAPPING u = zz DISCARDING DUPLICATES ).", source("zz")],
  ["d = CORRESPONDING #( c MAPPING a = s-zz ).", source("s-zz")],
  ["d = CORRESPONDING #( c MAPPING a = s-table_line ).", source("s-table_line")],
  ["d = CORRESPONDING #( c MAPPING a = c-a ).", source("c-a")],
  ["d = CORRESPONDING #( c MAPPING a = r->k ).", source("r->k")],
  ["d = CORRESPONDING #( c MAPPING s = r->* ).", source("r->*")],
  ["d = CORRESPONDING #( c MAPPING a = t[ 1 ]-k ).", source("t[ 1 ]-k")],
  ["d = CORRESPONDING #( c MAPPING u = t[] ).", source("t[]")],
  ["d = CORRESPONDING #( c2 MAPPING a = zz ).", source("zz")],
  ["d = CORRESPONDING #( hd MAPPING a = zz ).", source("zz")],
  ["dt = CORRESPONDING #( hd[] MAPPING a = zz ).", source("zz")],
  ["dt = CORRESPONDING #( ct MAPPING a = zz ).", source("zz")],
  ["dt = CORRESPONDING #( ct DISCARDING DUPLICATES MAPPING a = zz ).", source("zz")],
  ["dt = CORRESPONDING #( strs MAPPING a = zz ).", source("zz")],
  ["dt = CORRESPONDING #( c MAPPING a = zz ).", source("zz")],

  // specified twice
  ["d = CORRESPONDING #( c MAPPING a = so a = a ).", twice("a")],
  ["d = CORRESPONDING #( c MAPPING a = so A = a ).", twice("A")],
  ["d = CORRESPONDING #( c MAPPING a = so EXCEPT a ).", twice("a")],
  ["d = CORRESPONDING #( c EXCEPT a a ).", twice("a")],
  ["d = CORRESPONDING #( c MAPPING ( s = s MAPPING k = k ) s = s ).", twice("s")],
  ["d = CORRESPONDING #( c MAPPING ( s = s MAPPING k = k ) EXCEPT s ).", twice("s")],
  ["d = CORRESPONDING #( c MAPPING ( s = s MAPPING k = k EXCEPT k ) ).", twice("k")],

  // mapping rules in parentheses
  ["d = CORRESPONDING #( c MAPPING ( s = s MAPPING zz = k ) ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING ( s = s MAPPING k = zz ) ).", source("zz")],
  ["d = CORRESPONDING #( c MAPPING ( s = s MAPPING k = a ) ).", source("a")],
  ["d = CORRESPONDING #( c MAPPING ( s = s EXCEPT zz ) ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING ( zz = s EXCEPT k ) ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING ( s = zz EXCEPT k ) ).", source("zz")],
  ["d = CORRESPONDING #( c MAPPING ( u = t MAPPING k = zz ) ).", source("zz")],
  ["d = CORRESPONDING #( c MAPPING ( u = t DISCARDING DUPLICATES EXCEPT zz ) ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING ( s = t EXCEPT zz ) ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING b = b ( s = s EXCEPT k ) zz = a ).", target("zz")],
  ["d = CORRESPONDING #( c MAPPING ( a = so EXCEPT k ) ).", notStructured("a")],
  ["d = CORRESPONDING #( c MAPPING ( a = so EXCEPT * ) ).", notStructured("a")],
  ["d = CORRESPONDING #( c MAPPING ( s = a MAPPING k = k ) ).", notStructured("a")],
  ["d = CORRESPONDING #( c MAPPING ( s = r EXCEPT k ) ).", notStructured("r")],
  ["d = CORRESPONDING #( c MAPPING ( s = so(2) EXCEPT k ) ).", notStructured("so(2)")],

  // the target or the source has no components, or they are not known
  ["strs = CORRESPONDING #( strs EXCEPT * ).", EXCEPT_ALL],
  ["strs = CORRESPONDING #( strs EXCEPT table_line ).", target("table_line")],
  ["strs = CORRESPONDING #( ct MAPPING table_line = so ).", target("table_line")],
  ["<any> = CORRESPONDING #( c MAPPING a = so ).", target("a")],
  ["<any> = CORRESPONDING #( c EXCEPT * ).", EXCEPT_ALL],
  ["<st> = CORRESPONDING #( ct EXCEPT a ).", target("a")],
  ["d = CORRESPONDING #( <any> MAPPING a = so ).", source("so")],
  ["d = CORRESPONDING #( <any> MAPPING a = table_line ).", source("table_line")],
  ["dt = CORRESPONDING #( <st> MAPPING a = so ).", source("so")],

  // include groups
  ["g = CORRESPONDING #( c MAPPING gay = so ).", target("gay")],
  ["d = CORRESPONDING #( g MAPPING a = grp-zz ).", source("grp-zz")],

  // lookup table, the values come from the lookup table and go to the rows of the first table
  ["ct = CORRESPONDING #( ct FROM w USING la = a MAPPING so = a ).", source("a")],
  ["ct = CORRESPONDING #( ct FROM w USING la = a MAPPING la = lb ).", target("la")],
  ["ct = CORRESPONDING #( ct FROM w USING la = a EXCEPT lb ).", target("lb")],
  ["ct = CORRESPONDING #( ct FROM w USING la = a MAPPING so = lb EXCEPT so ).", twice("so")],
  ["ct = CORRESPONDING #( ct FROM w USING la = a MAPPING ( s = ls MAPPING k = zz ) ).", source("zz")],
  ["ct = CORRESPONDING #( ct FROM hs USING table_line = a MAPPING so = zz ).", source("zz")],
  ["<st> = CORRESPONDING #( ct FROM w USING la = a MAPPING zz = lb ).", target("zz")],
  ["names = CORRESPONDING #( rows FROM w USING la = a MAPPING q1 = lb ).", target("q1")],

  // the flags in "%control" do not change the names, the types of derived types are not known
  ["d = CORRESPONDING #( void USING CONTROL MAPPING zz = a ).", target("zz")],
  ["d = CORRESPONDING #( void USING CONTROL MAPPING a = b EXCEPT a ).", twice("a")],
  ["d = CORRESPONDING #( void USING CONTROL MAPPING a = b b = c a = d ).", twice("a")],
  ["d = CORRESPONDING #( void USING CONTROL EXCEPT zz ).", target("zz")],
  ["d = CORRESPONDING #( void USING CONTROL MAPPING ( s = x MAPPING zz = y ) ).", target("zz")],
  ["d = CORRESPONDING #( void USING CONTROL EXCEPT a CHANGING CONTROL ).", target("CHANGING")],
  ["dt = CORRESPONDING #( voids USING CONTROL MAPPING zz = a ).", target("zz")],
  ["void = CORRESPONDING #( c CHANGING CONTROL MAPPING a = zz ).", source("zz")],
  ["voids = CORRESPONDING #( ct CHANGING CONTROL MAPPING a = zz ).", source("zz")],
  ["voids = CORRESPONDING #( voids USING CONTROL FROM w USING la = a MAPPING x = zz ).", source("zz")],
];

const valid = [
  "d = CORRESPONDING #( c MAPPING a = so ).",
  "d = CORRESPONDING #( c MAPPING A = SO EXCEPT B ).",
  "d = CORRESPONDING #( c MAPPING a = so to = so ).",
  "d = CORRESPONDING #( c MAPPING to = a EXCEPT a ).",
  "d = CORRESPONDING #( c MAPPING a = so EXCEPT * ).",
  "d = CORRESPONDING #( c MAPPING a = s-k to = so(1) ).",
  "d = CORRESPONDING #( c MAPPING a = so+0(1) ).",
  "d = CORRESPONDING #( c MAPPING a = DEFAULT c2 to = so DEFAULT c2 ).",
  "d = CORRESPONDING #( c EXCEPT a to ).",
  "d = CORRESPONDING #( c EXCEPT table_line a ).",
  "d = CORRESPONDING #( hd MAPPING a = so ).",
  "dt = CORRESPONDING #( ct MAPPING a = so EXCEPT to ).",
  "lcl=>run( CORRESPONDING #( c MAPPING a = so ) ).",
  "sy = CORRESPONDING #( c MAPPING subrc = b ).",

  // mapping rules in parentheses
  "d = CORRESPONDING #( c MAPPING ( s = s MAPPING k = k ) ( u = t MAPPING k = k EXCEPT n ) a = so ).",
  "d = CORRESPONDING #( c MAPPING ( s = s EXCEPT k n ) ).",
  "d = CORRESPONDING #( c MAPPING ( s = t MAPPING k = k ) ).",
  "d = CORRESPONDING #( c MAPPING ( u = s EXCEPT k ) ).",
  "d = CORRESPONDING #( c MAPPING ( s = table_line EXCEPT k ) ).",
  "d = CORRESPONDING #( c MAPPING ( u = strs MAPPING k = table_line ) ).",
  "d = CORRESPONDING #( c MAPPING ( u = strs EXCEPT k ) ).",

  // a structure and an internal table, and elementary sources
  "d = CORRESPONDING #( ct MAPPING a = so ).",
  "dt = CORRESPONDING #( c MAPPING a = so ).",
  "dt = CORRESPONDING #( strs MAPPING a = table_line ).",
  "d = CORRESPONDING #( c2 MAPPING a = table_line ).",
  "d = CORRESPONDING #( c2 EXCEPT a ).",

  // include groups, a group and one of its components do not collide
  "g = CORRESPONDING #( c MAPPING ga = so gax = so ).",
  "g = CORRESPONDING #( c MAPPING grp = s ga = so ).",
  "g = CORRESPONDING #( c EXCEPT grp ga ).",
  "g = CORRESPONDING #( c MAPPING ( grp = s MAPPING ga = k ) ).",
  "d = CORRESPONDING #( g MAPPING a = grp-ga s = grp ).",
  "d = CORRESPONDING #( g MAPPING ( s = grp MAPPING k = ga ) ).",

  // generic and void types
  "d = CORRESPONDING #( <any> EXCEPT a ).",
  "d = CORRESPONDING #( <any> EXCEPT * ).",
  "d = CORRESPONDING #( <any> MAPPING a = DEFAULT c2 ).",
  "dt = CORRESPONDING #( <st> EXCEPT a ).",
  "d = CORRESPONDING #( void MAPPING a = zz EXCEPT b ).",
  "void = CORRESPONDING #( c MAPPING zz = a EXCEPT yy ).",
  "void = CORRESPONDING #( c EXCEPT * ).",
  "voids = CORRESPONDING #( ct MAPPING zz = a EXCEPT yy ).",
  "dt = CORRESPONDING #( voids MAPPING a = zz-yy ).",
  "d = CORRESPONDING #( c MAPPING a = v-zz ( v = v MAPPING zz = yy EXCEPT xx ) ).",
  "d = CORRESPONDING #( c MAPPING ( s = v MAPPING k = zz ) ).",

  // lookup table
  "ct = CORRESPONDING #( ct FROM w USING la = a MAPPING so = lb ).",
  "ct = CORRESPONDING #( ct FROM w USING la = a EXCEPT so ).",
  "ct = CORRESPONDING #( ct FROM w USING la = a MAPPING ( s = ls MAPPING k = k ) ).",
  "ct = CORRESPONDING #( ct FROM hs USING table_line = a MAPPING so = table_line ).",
  "<st> = CORRESPONDING #( ct FROM w USING la = a MAPPING so = lb ).",
  "<st> = CORRESPONDING #( ct FROM w USING la = a EXCEPT * ).",
  "names = CORRESPONDING #( rows FROM w USING la = a MAPPING a = lb EXCEPT b ).",

  // the mapping is defined in the behavior definition, nothing is known about the names
  "d = CORRESPONDING #( c MAPPING TO ENTITY ).",
  "d = CORRESPONDING #( BASE ( d ) c MAPPING TO ENTITY CHANGING CONTROL ).",
  "dt = CORRESPONDING #( ct MAPPING TO ENTITY ).",
  "names = CORRESPONDING #( rows MAPPING TO ENTITY ).",
  "void = CORRESPONDING #( c MAPPING TO ENTITY ).",
  "voids = CORRESPONDING #( ct MAPPING TO ENTITY ).",
  "d = CORRESPONDING #( void MAPPING TO ENTITY ).",
  "dt = VALUE #( ( CORRESPONDING #( c MAPPING TO ENTITY ) ) ).",
  "lcl=>run( CORRESPONDING #( c MAPPING TO ENTITY ) ).",
  "DATA(res) = CORRESPONDING ty_d( c MAPPING TO ENTITY ).\nres-to = 'A'.",
  "d = CORRESPONDING #( c MAPPING to = a ).",
  "d = CORRESPONDING #( void MAPPING FROM ENTITY USING CONTROL ).",
  "dt = CORRESPONDING #( voids MAPPING FROM ENTITY ).",

  // USING CONTROL and CHANGING CONTROL
  "d = CORRESPONDING #( void USING CONTROL ).",
  "dt = CORRESPONDING #( voids USING CONTROL ).",
  "dt = CORRESPONDING #( voids DISCARDING DUPLICATES USING CONTROL ).",
  "d = CORRESPONDING #( BASE ( d ) void USING CONTROL ).",
  "d = CORRESPONDING #( EXACT void USING CONTROL ).",
  "d = CORRESPONDING #( void USING CONTROL MAPPING a = zz to = %data-yy EXCEPT b ).",
  "d = CORRESPONDING #( void USING CONTROL MAPPING ( s = %data MAPPING k = zz EXCEPT n ) ).",
  "d = CORRESPONDING #( void USING CONTROL MAPPING a = %control-zz ).",
  "d = CORRESPONDING #( void USING CONTROL EXCEPT * ).",
  "dt = VALUE #( FOR row IN voids ( CORRESPONDING #( row USING CONTROL MAPPING a = zz ) ) ).",
  "lcl=>run( CORRESPONDING #( void USING CONTROL MAPPING a = zz ) ).",
  "DATA(res) = CORRESPONDING ty_d( void USING CONTROL ).\nres-to = 'A'.",
  "void = CORRESPONDING #( c CHANGING CONTROL MAPPING zz = a EXCEPT yy %control ).",
  "void = CORRESPONDING #( c CHANGING CONTROL MAPPING %control = s ).",
  "voids = CORRESPONDING #( ct CHANGING CONTROL MAPPING zz = a ).",
  "void = CORRESPONDING #( c CHANGING CONTROL EXCEPT * ).",
  "voids = CORRESPONDING #( voids USING CONTROL FROM w USING la = a MAPPING x = lb ).",
];

describe("syntax, names in MAPPING and EXCEPT of CORRESPONDING", () => {
  for (const [code, expected] of errors) {
    it("error: " + code, () => {
      const issues = runProgram(definitions + code);
      expect(issues.length).to.equal(1);
      expect(issues[0]?.getMessage()).to.contain(expected);
    });
  }

  for (const code of valid) {
    it("valid: " + code, () => {
      const issues = runProgram(definitions + code);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }
});

describe("syntax, CORRESPONDING with MAPPING TO ENTITY, USING CONTROL and CHANGING CONTROL", () => {
  const cases = [
    ["d = CORRESPONDING #( nope USING CONTROL MAPPING a = b ).", "nope"],
    ["d = CORRESPONDING #( BASE ( nope ) void USING CONTROL ).", "nope"],
    ["void = CORRESPONDING #( nope CHANGING CONTROL MAPPING a = b ).", "nope"],
    ["DATA(res) = CORRESPONDING ty_d( void USING CONTROL ).\nres-so = 'A'.", "so"],
    ["d = CORRESPONDING #( nope MAPPING TO ENTITY ).", "nope"],
    ["d = CORRESPONDING #( BASE ( nope ) c MAPPING TO ENTITY ).", "nope"],
    // the result has the type of the target
    ["DATA(res) = CORRESPONDING ty_d( c MAPPING TO ENTITY ).\nres-so = 'A'.", "so"],
  ];
  for (const [code, expected] of cases) {
    it("error: " + code, () => {
      const issues = runProgram(definitions + code);
      expect(issues.length).to.equal(1);
      expect(issues[0]?.getMessage()).to.contain(expected);
    });
  }
});

describe("syntax, CORRESPONDING with USING CONTROL in front of a lookup table", () => {
  it("the USING of the lookup table is reported if a component of the key is missing", () => {
    const code = "DATA l TYPE HASHED TABLE OF ty_w WITH UNIQUE KEY la lb.\n"
      + "voids = CORRESPONDING #( voids USING CONTROL FROM l\nUSING la = a ).";
    const issues = runProgram(definitions + code);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("missing in USING");
    expect(issues[0]?.getStart().getRow()).to.equal((definitions + code).split("\n").length);
  });
});
