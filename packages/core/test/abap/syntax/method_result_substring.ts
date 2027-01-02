import {expect} from "chai";
import {Registry} from "../../../src";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./_syntax_utils";

const formals: {[name: string]: string} = {
  c1: "ty_c1", c2: "ty_c2", c9: "ty_c9", c10: "ty_c10", n2: "ty_n2", n5: "ty_n5", x2: "ty_x2", x4: "ty_x4", d: "d", i: "i",
  string: "string", xstring: "xstring", csequence: "csequence", clike: "clike", any: "any", numeric: "numeric", mx: "ty_mx",
};

const HEAD = `
CLASS lcl DEFINITION DEFERRED.
TYPES ty_c1 TYPE c LENGTH 1.
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c9 TYPE c LENGTH 9.
TYPES ty_c10 TYPE c LENGTH 10.
TYPES ty_n2 TYPE n LENGTH 2.
TYPES ty_n5 TYPE n LENGTH 5.
TYPES ty_x2 TYPE x LENGTH 2.
TYPES ty_x4 TYPE x LENGTH 4.
TYPES: BEGIN OF ty_in,
         c TYPE c LENGTH 10,
         n TYPE n LENGTH 5,
       END OF ty_in.
TYPES: BEGIN OF ty_mx,
         a TYPE c LENGTH 4,
         i TYPE i,
       END OF ty_mx.
TYPES tt TYPE STANDARD TABLE OF ty_in WITH EMPTY KEY.
TYPES tmx TYPE STANDARD TABLE OF ty_mx WITH EMPTY KEY.
TYPES tc2 TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
TYPES tc10 TYPE STANDARD TABLE OF ty_c10 WITH EMPTY KEY.
TYPES: BEGIN OF ty_s,
         x  TYPE i,
         c  TYPE ty_c10,
         n  TYPE ty_n5,
         d  TYPE d,
         tm TYPE t,
         s  TYPE string,
         h  TYPE ty_x4,
         hs TYPE xstring,
         p  TYPE p LENGTH 5 DECIMALS 0,
         f  TYPE f,
         u  TYPE utclong,
         in TYPE ty_in,
         mx TYPE ty_mx,
         t  TYPE tt,
         ri TYPE REF TO i,
         rs TYPE REF TO ty_in,
         rc TYPE REF TO ty_c10,
         rt TYPE REF TO tt,
         o  TYPE REF TO lcl,
         v  TYPE voided,
       END OF ty_s.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA as TYPE ty_s.
    DATA ac TYPE ty_c10.
    DATA at TYPE tt.
    EVENTS ev EXPORTING VALUE(p) TYPE ty_c2.
    CLASS-METHODS gets IMPORTING p TYPE i OPTIONAL EXPORTING e TYPE i RETURNING VALUE(r) TYPE ty_s.
    CLASS-METHODS getr RETURNING VALUE(r) TYPE REF TO ty_s.
    CLASS-METHODS self RETURNING VALUE(r) TYPE REF TO lcl.
    METHODS inst RETURNING VALUE(r) TYPE ty_s.
    METHODS constructor IMPORTING p TYPE ty_c2 OPTIONAL.
    METHODS raise.
${Object.entries(formals).map(([name, type]) => `    CLASS-METHODS t_${name} IMPORTING p TYPE ${type}.`).join("\n")}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD gets.
  ENDMETHOD.
  METHOD getr.
  ENDMETHOD.
  METHOD self.
  ENDMETHOD.
  METHOD inst.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
  METHOD raise.
    DATA(m) = inst( )-c+1(2).
    m = me->inst( )-c+1(2).
    RAISE EVENT ev EXPORTING p = gets( )-c+1(2).
  ENDMETHOD.
${Object.keys(formals).map(name => `  METHOD t_${name}.\n  ENDMETHOD.`).join("\n")}
ENDCLASS.
DATA s TYPE string.
DATA xs TYPE xstring.
DATA i TYPE i.
DATA off TYPE i.
DATA len TYPE i.
DATA c2 TYPE ty_c2.
DATA vs TYPE ty_s.
DATA gt TYPE tt.
DATA vt TYPE tc2.
DATA vt10 TYPE tc10.
DATA vmx TYPE tmx.
DATA l TYPE REF TO lcl.
DATA r TYPE REF TO ty_s.
CONSTANTS k2 TYPE i VALUE 2.
CONSTANTS k20 TYPE i VALUE 20.
`;

// a statement that does not parse has no findings, so this is checked too
function expectParsed(abap: string): void {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const statements = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
  expect(statements.filter(s => s.get() instanceof Unknown).map(s => s.concatTokens()).join()).to.equal("");
}

function findings(statement: string): string[] {
  expectParsed(HEAD + statement);
  return runProgram(HEAD + statement, [], undefined, "^(?!VOIDED)").map(i => i.getMessage());
}

function scopes(statement: string): ISpaghettiScopeNode[] {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", HEAD + statement)).parse();
  const ret: ISpaghettiScopeNode[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    ret.push(node);
    node.getChildren().forEach(collect);
  };
  collect(new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti.getTop());
  return ret;
}

describe("syntax, an offset, a length or [] behind a component of a method result", () => {

  const ok = [
    "s = lcl=>gets( )-c+1(2).",
    "s = lcl=>gets( )-c(2).",
    "s = lcl=>gets( )-c+1.",
    "s = lcl=>gets( )-c+1(*).",
    "s = lcl=>gets( )-c(*).",
    "s = lcl=>gets( )-c+off(len).",
    "s = lcl=>gets( )-c+k2(k2).",
    "s = lcl=>gets( )-c+1(vs-x).",
    // left to the runtime
    "s = lcl=>gets( )-c+20(len).",
    "s = lcl=>gets( )-c+off(20).",
    // the whole field
    "s = lcl=>gets( )-x(4).",
    "s = lcl=>gets( )-x+0(4).",
    "s = lcl=>gets( )-x(*).",
    "s = lcl=>gets( )-p(5).",
    // other types
    "s = lcl=>gets( )-in-c+1(2).",
    "s = lcl=>gets( )-n+1(2).",
    "s = lcl=>gets( )-d+4(2).",
    "s = lcl=>gets( )-tm(2).",
    "s = lcl=>gets( )-s+100(2).",
    "s = lcl=>gets( )-s(0).",
    "s = lcl=>gets( )-h+1(2).",
    "xs = lcl=>gets( )-hs+1(2).",
    "xs = lcl=>gets( )-hs(0).",
    "s = lcl=>gets( )-mx+1(2).",
    "vs-mx = lcl=>gets( )-mx+1(2).",
    // the body of an internal table
    "gt = lcl=>gets( )-t[].",
    "DATA(z) = lcl=>gets( )-t[]. gt = z.",
    "i = lines( lcl=>gets( )-t[] ).",
    "LOOP AT lcl=>gets( )-t[] INTO DATA(z). ENDLOOP.",
    "READ TABLE lcl=>gets( )-t[] INDEX 1 INTO DATA(z).",
    "APPEND LINES OF lcl=>gets( )-t[] TO gt.",
    "gt = VALUE #( FOR w IN lcl=>gets( )-t[] ( w ) ).",
    // through a reference
    "i = lcl=>gets( )-ri->*.",
    "s = lcl=>gets( )-rs->*-c+1(2).",
    "s = lcl=>gets( )-rs->c+1(2).",
    "s = lcl=>gets( )-rc->*+1(2).",
    "s = lcl=>gets( )-rc->*(2).",
    "gt = lcl=>gets( )-rt->*[].",
    "s = lcl=>gets( )-o->ac+1(2).",
    "gt = lcl=>gets( )-o->at[].",
    // the call in front
    "s = lcl=>self( )->inst( )-c+1(2).",
    "s = lcl=>gets( p = 1 )-c+1(2).",
    "s = lcl=>gets( IMPORTING e = i )-c+1(2).",
    "s = l->inst( )-c+1(2).",
    "s = NEW lcl( )->inst( )-c+1(2).",
    "s = CAST lcl( l )->inst( )-c+1(2).",
    // operand positions
    "s = lcl=>gets( )-c+1(2) && 'a'.",
    "s = 'a' && lcl=>gets( )-mx+1(2) && 'b'.",
    "s = |a{ lcl=>gets( )-mx+1(2) }{ lcl=>gets( )-c+1(2) WIDTH = 5 }|.",
    "IF lcl=>gets( )-c+1(2) = 'AB' AND 'AB' = lcl=>gets( )-c+1(2). ENDIF.",
    "IF lcl=>gets( )-c+1(2) CO 'AB' OR lcl=>gets( )-c+1(2) IS INITIAL. ENDIF.",
    "CASE lcl=>gets( )-c+1(2). WHEN 'A'. ENDCASE.",
    "vt = VALUE #( ( lcl=>gets( )-c+1(2) ) ).",
    "vs = VALUE #( c = lcl=>gets( )-c+1(2) ).",
    "i = strlen( lcl=>gets( )-c+1(2) ).",
    "i = xstrlen( lcl=>gets( )-h+1(2) ).",
    "s = to_upper( lcl=>gets( )-c+1(2) ).",
    "s = CONV string( lcl=>gets( )-c+1(2) ).",
    "c2 = EXACT #( lcl=>gets( )-c+1(2) ).",
    "i = 1 + lcl=>gets( )-c+1(2) * 2.",
    "i = - lcl=>gets( )-c+1(2).",
    "s = COND #( WHEN i = 1 THEN lcl=>gets( )-c+1(2) ).",
    "APPEND lcl=>gets( )-c+1(2) TO vt.",
    "INSERT lcl=>gets( )-c+1(2) INTO TABLE vt10.",
    "INSERT lcl=>gets( )-mx+1(2) INTO TABLE vmx.",
    "SPLIT lcl=>gets( )-c+1(2) AT 'A' INTO s s.",
    "WRITE lcl=>gets( )-c+1(2).",
    "l = NEW lcl( lcl=>gets( )-c+1(2) ).",
    "l = NEW lcl( lcl=>gets( )-c+1(len) ).",
    "CREATE OBJECT l EXPORTING p = lcl=>gets( )-c+1(2).",
    // void
    "s = lcl=>gets( )-v+1(2).",
    "s = lcl=>gets( )-v-a+1(2).",
    "gt = lcl=>gets( )-v-a[].",
    "s = voided=>get( )-a+1(2).",
    "lcl=>t_c2( voided=>get( )-a+1(len) ).",
    "DATA(z) = voided=>get( )-a+1(2). s = z.",
  ];
  for (const statement of ok) {
    it("ok: " + statement, () => {
      expect(findings(statement).join()).to.equal("");
    });
  }

  const errors: {[statement: string]: string} = {
    "s = lcl=>gets( )-c+20(2).": "Offset 20 is outside",
    "s = lcl=>gets( )-c+k20(2).": "Offset 20 is outside",
    "s = lcl=>gets( )-c(20).": "Length 20 exceeds",
    "s = lcl=>gets( )-c+9(2).": "Length 2 exceeds",
    "s = lcl=>gets( )-c+1(0).": "must be greater than 0",
    "s = lcl=>gets( )-c(0).": "must be greater than 0",
    "s = lcl=>gets( )-c+nope(2).": `"nope" not found`,
    "s = lcl=>gets( )-c+1(nope).": `"nope" not found`,
    "s = lcl=>gets( )-x+1(1).": "does not permit substrings",
    "s = lcl=>gets( )-x(1).": "does not permit substrings",
    "s = lcl=>gets( )-p+1(1).": "does not permit substrings",
    "s = lcl=>gets( )-f+1(1).": "does not permit substrings",
    "s = lcl=>gets( )-u+1(1).": "does not permit substrings",
    "s = lcl=>gets( )-in-c+20(2).": "Offset 20 is outside",
    "s = lcl=>gets( )-n+9(2).": "Offset 9 is outside",
    "s = lcl=>gets( )-d+8(1).": "Offset 8 is outside",
    "s = lcl=>gets( )-tm(7).": "Length 7 exceeds",
    "s = lcl=>gets( )-h+4(1).": "Offset 4 is outside",
    "s = lcl=>gets( )-mx+3(2).": "Length 2 exceeds",
    "i = lcl=>gets( )-x[].": "only possible behind an internal table",
    "s = lcl=>gets( )-c[].": "only possible behind an internal table",
    "s = lcl=>gets( )-s[].": "only possible behind an internal table",
    "DATA(z) = lcl=>gets( )-in[].": "only possible behind an internal table",
    "i = lcl=>gets( )-o->ac[].": "only possible behind an internal table",
    "s = lcl=>gets( )-rs->*-c+20(2).": "Offset 20 is outside",
    "s = lcl=>gets( )-rs->c+20(2).": "Offset 20 is outside",
    "s = lcl=>gets( )-rc->*+20(2).": "Offset 20 is outside",
    "s = lcl=>gets( )-o->ac+20(2).": "Offset 20 is outside",
    "s = lcl=>self( )->inst( )-c+20(2).": "Offset 20 is outside",
    "s = lcl=>gets( p = 1 )-c+20(2).": "Offset 20 is outside",
    "s = NEW lcl( )->inst( )-c+20(2).": "Offset 20 is outside",
    "DATA(z) = lcl=>gets( )-t[ 1 ].": "table expression is not possible",
    "DATA(z) = lcl=>gets( )-table_line.": `"table_line" not found`,
    "s = lcl=>gets( )-nope+1(2).": `"nope" not found`,
    "LOOP AT lcl=>gets( )-c+1(2) INTO DATA(z). ENDLOOP.": "",
  };
  for (const [statement, message] of Object.entries(errors)) {
    it("error: " + statement, () => {
      const messages = findings(statement);
      expect(messages.length).to.equal(1, messages.join());
      expect(messages[0]).to.contain(message);
    });
  }

  // the actual parameter is the substring, it is converted to a longer field or a string
  const parameters: {[actual: string]: string} = {
    "lcl=>gets( )-c+1(2)": "c2 c9 c10 string csequence clike any",
    "lcl=>gets( )-c(2)": "c2 c9 c10 string csequence clike any",
    "lcl=>gets( )-c+k2(k2)": "c2 c9 c10 string csequence clike any",
    "lcl=>gets( )-c+off(2)": "c2 c9 c10 string csequence clike any",
    "lcl=>gets( )-c+1": "c9 c10 string csequence clike any",
    "lcl=>gets( )-c+1(*)": "c9 c10 string csequence clike any",
    "lcl=>gets( )-c": "c10 string csequence clike any",
    "lcl=>gets( )-mx+1(2)": "c2 c9 c10 string csequence clike any",
    "lcl=>gets( )-rs->c+1(2)": "c2 c9 c10 string csequence clike any",
    // the length is not known
    "lcl=>gets( )-c+1(len)": "c1 c2 c9 c10 csequence clike any",
    "lcl=>gets( )-c+off": "c1 c2 c9 c10 csequence clike any",
    "lcl=>getr( )->c+1(len)": "c1 c2 c9 c10 csequence clike any",
    "lcl=>getr( )->*-c+1(len)": "c1 c2 c9 c10 csequence clike any",
    "lcl=>gets( )-n+1(len)": "n2 n5 clike any",
    "lcl=>gets( )-n+off": "n2 n5 clike any",
    "lcl=>gets( )-d+4(len)": "n2 n5 clike any",
    "lcl=>gets( )-h+1(len)": "x2 x4 any",
    "lcl=>gets( )-n+1(2)": "n2 n5 clike any",
    "lcl=>gets( )-d+4(2)": "n2 n5 clike any",
    "lcl=>gets( )-d(8)": "d clike any",
    "lcl=>gets( )-s+1(2)": "string csequence clike any",
    "lcl=>gets( )-h+1(2)": "x2 x4 xstring any",
    "lcl=>gets( )-hs+1(2)": "xstring any",
    "lcl=>gets( )-x(4)": "i any numeric",
  };
  for (const [actual, expected] of Object.entries(parameters)) {
    it("parameters: " + actual, () => {
      const names = Object.keys(formals);
      const abap = HEAD + names.map(name => `lcl=>t_${name}( ${actual} ).`).join("\n");
      expectParsed(abap);
      const refused = runProgram(abap).map(i => i.getStart().getRow() - HEAD.split("\n").length);
      expect(names.filter((_, index) => refused.includes(index) === false).join(" ")).to.equal(expected);
    });
  }

  // a declaration takes the type of the whole field
  const declarations: {[statement: string]: string} = {
    "DATA(z) = lcl=>gets( )-c+1(2).": "c LENGTH 10",
    "FINAL(z) = lcl=>gets( )-c+1(len).": "c LENGTH 10",
    "DATA(z) = lcl=>gets( )-n+1(2).": "n LENGTH 5",
    "DATA(z) = lcl=>gets( )-d+4(2).": "d",
    "DATA(z) = lcl=>gets( )-h+1(2).": "x LENGTH 4",
    "DATA(z) = lcl=>getr( )->c+1(2).": "c LENGTH 10",
    "DATA(z) = lcl=>getr( )->*-c+1(2).": "c LENGTH 10",
    "DATA(z) = CAST ty_s( r )->c+1(2).": "c LENGTH 10",
    "DATA(z) = CAST ty_s( r )->*-c+1(2).": "c LENGTH 10",
    "DATA(z) = COND #( WHEN i = 1 THEN lcl=>gets( )-c+1(2) ).": "c LENGTH 10",
    "DATA(z) = COND #( LET q = lcl=>gets( )-c+1(2) IN WHEN i = 1 THEN q ).": "c LENGTH 10",
    "DATA(z) = SWITCH #( i WHEN 1 THEN lcl=>gets( )-c+1(2) ).": "c LENGTH 10",
    "DATA(z) = REDUCE #( INIT q = lcl=>gets( )-c+1(2) FOR j = 1 UNTIL j > 3 NEXT q = q ).": "c LENGTH 10",
    "DATA(z) = EXACT #( lcl=>gets( )-c+1(2) ).": "c LENGTH 10",
    "LOOP AT gt INTO DATA(wa) GROUP BY lcl=>gets( )-c+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 10",
    // unlike the substring of a data object, and an expression
    "DATA(z) = r->c+1(2).": "c LENGTH 2",
    "DATA(z) = vs-c+1(2).": "c LENGTH 2",
    "DATA(z) = lcl=>gets( )-c+1(2) && 'a'.": "string",
  };
  for (const [statement, expected] of Object.entries(declarations)) {
    it("declaration: " + statement, () => {
      expect(findings(statement).join()).to.equal("");
      const nodes = scopes(statement);
      expect(nodes.map(n => n.getData().vars["Z"]?.getType().toABAP()).filter(t => t !== undefined)).to.deep.equal([expected]);
    });
  }

  it("declaration: a structure with a character-like initial part", () => {
    expect(findings("DATA(z) = lcl=>gets( )-mx+1(2). i = z-i.").join()).to.equal("");
  });

  it("the offset, the length and an attribute are read", () => {
    const found = scopes("s = lcl=>gets( )-o->ac+off(len).").flatMap(n => n.getData().references)
      .filter(r => r.referenceType === ReferenceType.DataReadReference && r.position.getName() !== "me")
      .map(r => r.position.getName());
    expect(found).to.deep.equal(["ac", "off", "len"]);
  });

});
