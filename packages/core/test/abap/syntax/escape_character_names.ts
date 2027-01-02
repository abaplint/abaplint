import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

const TOP = `REPORT zfoobar.
TYPES: BEGIN OF ty_row, a TYPE i, b TYPE i, END OF ty_row.
TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
INTERFACE lif.
  CONSTANTS const TYPE i VALUE 1.
  METHODS im IMPORTING p TYPE i OPTIONAL.
ENDINTERFACE.
CLASS lcx DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    METHODS constructor IMPORTING p TYPE i textid LIKE textid OPTIONAL previous LIKE previous OPTIONAL.
ENDCLASS.
CLASS lcx IMPLEMENTATION.
  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
  ENDMETHOD.
ENDCLASS.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    CONSTANTS const TYPE i VALUE 1.
    CLASS-DATA count TYPE i.
    CLASS-DATA row TYPE ty_row.
    CLASS-DATA inst TYPE REF TO lcl.
    DATA attr TYPE i.
    EVENTS ev EXPORTING VALUE(p) TYPE i OPTIONAL.
    CLASS-EVENTS cev.
    CLASS-METHODS m IMPORTING p TYPE i RETURNING VALUE(r) TYPE i.
    METHODS constructor IMPORTING p TYPE i.
    METHODS n.
    CLASS-METHODS on_ev FOR EVENT ev OF lcl.
    CLASS-METHODS on_cev FOR EVENT cev OF lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif~im.
  ENDMETHOD.
  METHOD m.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
  METHOD n.
  ENDMETHOD.
  METHOD on_ev.
  ENDMETHOD.
  METHOD on_cev.
  ENDMETHOD.
ENDCLASS.
`;

const DATA = `DATA a TYPE i.
DATA row TYPE ty_row.
DATA rows TYPE ty_rows.
DATA str TYPE string.
DATA obj TYPE REF TO lcl.
DATA any TYPE REF TO object.
DATA intf TYPE REF TO lif.
DATA cx TYPE REF TO cx_root.
`;

const CX_ROOT = `CLASS cx_root DEFINITION PUBLIC ABSTRACT.
  PUBLIC SECTION.
    DATA textid TYPE c LENGTH 32.
    DATA previous TYPE REF TO cx_root.
    METHODS constructor IMPORTING textid LIKE textid OPTIONAL previous LIKE previous OPTIONAL.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.`;

const CX_STATIC_CHECK = `CLASS cx_static_check DEFINITION PUBLIC ABSTRACT INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.`;

/** by default every unknown name is an error, a class that is not found cannot end up as void in silence */
function parse(abap: string, errorNamespace = "."): Registry {
  const config = Config.getDefault(Version.v816).get();
  config.syntax.errorNamespace = errorNamespace;
  config.rules = {"check_syntax": true, "parser_error": true, "implement_methods": true};
  return new Registry(new Config(JSON.stringify(config)))
    .addFile(new MemoryFile("cx_root.clas.abap", CX_ROOT))
    .addFile(new MemoryFile("cx_static_check.clas.abap", CX_STATIC_CHECK))
    .addFile(new MemoryFile("zfoobar.prog.abap", TOP + abap)).parse() as Registry;
}

function run(abap: string, errorNamespace?: string): string[] {
  return parse(abap, errorNamespace).findIssues().map(i => i.getMessage());
}

/** everything in the scopes of the program that has a name: scopes, declarations, their types, references */
function names(abap: string, errorNamespace: string): string[] {
  const reg = parse(abap, errorNamespace);
  const ret: string[] = [];
  const walk = (node: ISpaghettiScopeNode) => {
    const data = node.getData();
    if (node.getIdentifier().filename === "zfoobar.prog.abap") {
      ret.push(node.getIdentifier().sname, ...Object.keys(data.cdefs), ...Object.keys(data.deferred));
      for (const list of [data.vars, data.types]) {
        for (const name in list) {
          const type = list[name].getType();
          ret.push(name + " " + type.toText(0) + " " + type.getQualifiedName());
        }
      }
      for (const r of data.references) {
        ret.push(`${r.position.getName()} ${r.referenceType} ${r.resolved?.getName()} ${JSON.stringify(r.extra)}`);
      }
    }
    node.getChildren().forEach(walk);
  };
  const program = reg.getObject("PROG", "ZFOOBAR") as ABAPObject;
  walk(new SyntaxLogic(reg, program).run().spaghetti.getTop());
  ret.push(...program.getABAPFiles()[0].getInfo().listClassDefinitions().map(c => JSON.stringify(
    [c.name, c.superClassName, c.attributes.map(a => a.name), c.methods.map(m => [m.name, m.raising, m.exceptions])])));
  return ret;
}

const unescape = (abap: string) => abap.replace(/!/g, "");

// "!" in front of the name of a class or interface
const CLASSES = [
  "a = !lcl=>m( a ).",
  "!lcl=>m( a ).",
  "CALL METHOD !lcl=>m EXPORTING p = a RECEIVING r = a.",
  "a = !lcl=>count.",
  "a = !lcl=>row-a.",
  "!lcl=>count = 1.",
  "!lcl=>row-a = 1.",
  "CLEAR !lcl=>count.",
  "a = !lif=>const.",
  "a = !lcl=>lif~const.",
  "a = !lcl=>inst->attr.",
  "!lcl=>inst->attr = 1.",
  "!lcl=>inst->n( ).",
  "a = !lcl=>m( !lcl=>count ) + !lcl=>const.",
  "str = |{ !lcl=>count }|.",
  "IF !lcl=>m( 1 ) = !lcl=>const.\nENDIF.",
  "LOOP AT rows INTO row WHERE a = !lcl=>const.\nENDLOOP.",
  "DATA foo LIKE !lcl=>count.",
  "DATA foo LIKE !lcl=>row-a.",
  "CONSTANTS foo TYPE i VALUE !lcl=>const.",
  "CONSTANTS foo TYPE i VALUE !lif=>const.",
  "FIELD-SYMBOLS <foo> LIKE !lcl=>count.",
  "DATA BEGIN OF foo.\nINCLUDE STRUCTURE !lcl=>row.\nDATA END OF foo.",
  "DATA(foo) = REF #( !lcl=>count ).",
  "ASSIGN !lcl=>count TO FIELD-SYMBOL(<foo>).",
  "CREATE OBJECT any TYPE !lcl EXPORTING p = a.",
  "CREATE OBJECT intf TYPE !lcl EXPORTING p = a.",
  "SET HANDLER !lcl=>on_ev FOR obj.",
  "SET HANDLER !lcl=>on_ev FOR ALL INSTANCES.",
  "SET HANDLER !lcl=>on_cev.",
  "IF any IS INSTANCE OF !lcl.\nENDIF.",
  "CASE TYPE OF any.\nWHEN TYPE !lcl INTO obj.\nENDCASE.",
  "TRY.\nCATCH !cx_root.\nENDTRY.",
  "TRY.\nCATCH !cx_root INTO cx.\nENDTRY.",
  "TRY.\nCATCH !cx_root INTO DATA(foo).\nENDTRY.",
  "TRY.\nRAISE EXCEPTION TYPE !lcx EXPORTING p = a.\nCATCH !lcx.\nENDTRY.",
  "TRY.\na = COND #( WHEN a = 1 THEN 1 ELSE THROW !lcx( p = a ) ).\nCATCH lcx.\nENDTRY.",
];

// "!" in front of the name of a formal parameter that is passed
const PARAMETERS = [
  "CREATE OBJECT obj EXPORTING !p = a.",
  "CREATE OBJECT any TYPE !lcl EXPORTING !p = a.",
  "obj = NEW lcl( !p = a ).",
  "obj = NEW #( !p = a ).",
  "a = lcl=>m( !p = a ).",
  "CALL METHOD lcl=>m EXPORTING !p = a RECEIVING !r = a.",
  "obj->lif~im( !p = 1 ).",
  "TRY.\nRAISE EXCEPTION TYPE lcx EXPORTING !p = a !previous = cx.\nCATCH lcx.\nENDTRY.",
  "TRY.\na = COND #( WHEN a = 1 THEN 1 ELSE THROW lcx( !p = a ) ).\nCATCH lcx.\nENDTRY.",
  "CALL FUNCTION 'ZFOO' EXPORTING !p = a IMPORTING !q = a EXCEPTIONS !foo = 1 !others = 2.",
];

// "!" in front of the name of a component
const COMPONENTS = [
  "row = VALUE #( !b = 1 ).",
  "row = VALUE #( !b = 1 !a = 2 ).",
  "row = VALUE ty_row( !b = 1 ).",
  "row = VALUE #( BASE !row !b = 1 ).",
  "row = VALUE #( LET !x = 1 IN !b = !x ).",
  "rows = VALUE #( ( !a = 1 !b = 2 ) ).",
  "rows = VALUE #( !a = 1 ( !b = 2 ) ( b = 3 ) ).",
  "rows = VALUE #( BASE !rows ( !a = 1 ) ).",
  "rows = VALUE #( FOR !w IN !rows ( !a = !w-a b = w-b ) ).",
  "DATA(foo) = NEW ty_row( !b = 1 ).",
  "row = CORRESPONDING #( row EXCEPT !b ).",
  "READ TABLE rows INTO row TRANSPORTING !a WITH KEY b = 1.",
];

// "!" in front of the name that is declared, it is used without "!"
const DECLARATIONS = [
  "TYPES !foo TYPE i.\nDATA bar TYPE foo.",
  "TYPES: BEGIN OF !foo, !x TYPE i, END OF !foo.\nDATA bar TYPE foo.\na = bar-x.",
  "TYPES: BEGIN OF foo.\nINCLUDE TYPE ty_row AS !grp.\nTYPES END OF foo.\nDATA bar TYPE foo.\na = bar-grp-a + bar-a.",
  "TYPES: BEGIN OF ENUM !foo, !one, !two, END OF ENUM !foo.\nDATA bar TYPE foo.\nbar = one.",
  "TYPES !foo TYPE STANDARD TABLE OF i WITH DEFAULT KEY.\nDATA bar TYPE foo.",
  "DATA foo LIKE REF TO !row.",
  "DATA: BEGIN OF !foo, x TYPE i, y LIKE foo-x, END OF foo.\na = foo-y.",
  "DATA: BEGIN OF foo, BEGIN OF !x, y TYPE i, END OF !x, z LIKE !foo-x-y, END OF foo.\na = foo-z.",
  "PARAMETERS !p_234567 TYPE i.\na = p_234567.",
  "SELECT-OPTIONS !s_234567 FOR a.\nCLEAR s_234567[].",
];

const DEFINITIONS = [
  `CLASS !foo DEFINITION.
  PUBLIC SECTION.
    CONSTANTS !one TYPE i VALUE 1.
    CONSTANTS two TYPE i VALUE !foo=>one.
    DATA !attr LIKE !foo=>two.
    METHODS !m IMPORTING !p TYPE i.
ENDCLASS.
CLASS !foo IMPLEMENTATION.
  METHOD !m.
    me->attr = p.
    m( !p = attr ).
  ENDMETHOD.
ENDCLASS.`,
  `CLASS foo DEFINITION INHERITING FROM !lcl.
  PUBLIC SECTION.
    METHODS !constructor.
    METHODS !n REDEFINITION.
ENDCLASS.
CLASS foo IMPLEMENTATION.
  METHOD !constructor.
    super->constructor( !p = 1 ).
  ENDMETHOD.
  METHOD n.
    attr = 1.
    !super->n( ).
  ENDMETHOD.
ENDCLASS.`,
  `CLASS foo DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES im FOR !lif~im.
ENDCLASS.
CLASS foo IMPLEMENTATION.
  METHOD !lif~im.
    im( ).
  ENDMETHOD.
ENDCLASS.`,
  `CLASS !bar DEFINITION DEFERRED.
CLASS foo DEFINITION FRIENDS !bar.
  PRIVATE SECTION.
    CLASS-DATA count TYPE i.
    DATA ref TYPE REF TO bar.
ENDCLASS.
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS m.
ENDCLASS.
CLASS bar IMPLEMENTATION.
  METHOD m.
    !foo=>count = 1.
  ENDMETHOD.
ENDCLASS.`,
  `CLASS foo DEFINITION.
  PUBLIC SECTION.
    METHODS m RAISING !lcx.
    METHODS classic EXCEPTIONS !failed.
    METHODS h FOR EVENT !ev OF !lcl IMPORTING !p !sender.
ENDCLASS.
CLASS foo IMPLEMENTATION.
  METHOD m.
    RAISE EXCEPTION TYPE lcx EXPORTING p = 1.
  ENDMETHOD.
  METHOD classic.
    RAISE !failed.
  ENDMETHOD.
  METHOD h.
    sender->attr = p.
  ENDMETHOD.
ENDCLASS.`,
  `CLASS foo DEFINITION.
  PUBLIC SECTION.
    EVENTS !ev EXPORTING VALUE(p) TYPE i.
    METHODS m.
ENDCLASS.
CLASS foo IMPLEMENTATION.
  METHOD m.
    RAISE EVENT !ev EXPORTING !p = 1.
  ENDMETHOD.
ENDCLASS.`,
  `CLASS foo DEFINITION CREATE PRIVATE.
  PUBLIC SECTION.
    CLASS-METHODS m.
ENDCLASS.
CLASS foo IMPLEMENTATION.
  METHOD m.
    DATA o TYPE REF TO foo.
    CREATE OBJECT o TYPE !foo.
    !foo=>m( ).
  ENDMETHOD.
ENDCLASS.`,
];

describe("check_syntax, the escape character in front of names", () => {

  for (const [title, list] of Object.entries({CLASSES, PARAMETERS, COMPONENTS, DECLARATIONS})) {
    describe(title.toLowerCase(), () => {
      for (const abap of list) {
        it(abap.replace(/\n/g, " "), () => {
          expect(run(DATA + abap)).to.deep.equal([]);
          // the same names, types and references as without "!", also if the error namespace is the default one
          for (const namespace of [".", "^(Z|Y|!)"]) {
            expect(names(DATA + abap, namespace)).to.deep.equal(names(DATA + unescape(abap), namespace));
          }
        });
      }
    });
  }

  describe("definitions", () => {
    for (const abap of DEFINITIONS) {
      it(abap.split("\n")[0] + " " + (abap.match(/!\S+/g) ?? []).join(" "), () => {
        expect(run(abap)).to.deep.equal([]);
        for (const namespace of [".", "^(Z|Y|!)"]) {
          expect(names(abap, namespace)).to.deep.equal(names(unescape(abap), namespace));
        }
      });
    }
  });

  it("a void class, its name does not have the escape character", () => {
    const abap = "a = !cl_void=>count.\n!cl_void=>count = a.\na = !cl_void=>m( ).\n!cl_void=>m( ).\n"
      + "CREATE OBJECT any TYPE !cl_void.\nTRY.\nCATCH !cx_void INTO DATA(foo).\nENDTRY.\n"
      + "IF any IS INSTANCE OF !cl_void.\nENDIF.\nDATA bar LIKE !cl_void=>count.\nCONSTANTS con TYPE i VALUE !cl_void=>const.";
    expect(run(DATA + abap, "^Z")).to.deep.equal([]);
    expect(names(DATA + abap, "^Z").join("\n")).to.not.include("!");
    expect(names(DATA + abap, "^Z")).to.deep.equal(names(DATA + unescape(abap), "^Z"));
  });

  it("TABLES", () => {
    expect(names("TABLES !sbook.\nsbook-foo = '1'.", "^Z").join("\n")).to.not.include("!");
  });

  describe("still reported, the message has the name without the escape character", () => {
    const tests: {abap: string, message: string}[] = [
      {abap: "a = !znope=>count.", message: "Unknown class znope"},
      {abap: "a = !znope=>m( ).", message: "Class znope not found"},
      {abap: "CREATE OBJECT any TYPE !znope.", message: "TYPE \"znope\" not found"},
      {abap: "RAISE EXCEPTION TYPE !znope.", message: "RAISE, unknown class znope"},
      {abap: "TRY.\nCATCH !znope.\nENDTRY.", message: "CATCH, unknown class ZNOPE"},
      {abap: "TRY.\nCATCH lcx !lcx.\nENDTRY.", message: "Duplicate class name in CATCH: LCX"},
      {abap: "TRY.\nCATCH cx_root.\nCATCH !lcx.\nENDTRY.", message: "CATCH of LCX after the CATCH of its superclass CX_ROOT"},
      {abap: "IF any IS INSTANCE OF !znope.\nENDIF.", message: "Class ZNOPE not found"},
      {abap: "a = !obj=>count.", message: "\"obj\" is not a class or interface, => cannot be used with a data object"},
      {abap: "CREATE OBJECT obj EXPORTING !nope = a.", message: "constructor parameter \"NOPE\" does not exist"},
      {abap: "CREATE OBJECT obj.", message: "constructor parameter \"P\" must be supplied"},
      {abap: "CREATE OBJECT obj EXPORTING p = a !p = a.", message: "Method parameter \"P\" is supplied more than once"},
      {abap: "CREATE OBJECT obj EXPORTING p = a p = a.", message: "Method parameter \"P\" is supplied more than once"},
      {abap: "obj = NEW lcl( p = a !p = a ).", message: "Method parameter \"P\" is supplied more than once"},
      {abap: "RAISE EXCEPTION TYPE lcx EXPORTING !p = a p = a.", message: "Method parameter \"P\" is supplied more than once"},
      {abap: "CALL FUNCTION 'ZFOO' EXPORTING p = a !p = a.", message: "Function module parameter \"P\" is supplied more than once"},
      {abap: "CALL FUNCTION 'ZFOO' EXCEPTIONS foo = 1 !foo = 2.", message: "Exception \"FOO\" is supplied more than once"},
      {abap: "row = VALUE #( !nope = 1 ).", message: "field nope does not exist in structure"},
      {abap: "row = VALUE #( b = 1 !b = 1 ).", message: "Duplicate field assignment"},
      {abap: "rows = VALUE #( ( b = 1 !b = 1 ) ).", message: "Duplicate field assignment"},
      {abap: "DATA(foo) = NEW ty_row( b = 1 !b = 1 ).", message: "Duplicate field assignment"},
      {abap: "row = CORRESPONDING #( row EXCEPT b !b ).", message: "CORRESPONDING, the component \"b\" is specified more than once"},
      {abap: "row = CORRESPONDING #( row EXCEPT !nope ).", message: "CORRESPONDING, component \"nope\" not found in the target"},
      {abap: "READ TABLE rows INTO row TRANSPORTING !nope INDEX 1.", message: "READ TABLE, field nope not found in source"},
      {abap: "PARAMETERS !p_2345678 TYPE i.", message: "Parameter name too long, p_2345678"},
    ];
    for (const {abap, message} of tests) {
      it(abap.replace(/\n/g, " "), () => {
        expect(run(DATA + abap)).to.deep.equal([message]);
      });
    }

    it("class defined twice", () => {
      expect(run("CLASS foo DEFINITION.\nENDCLASS.\nCLASS !foo DEFINITION.\nENDCLASS.")).to.deep.equal(["Class \"FOO\" already defined"]);
    });

    it("method without definition or implementation", () => {
      const abap = "CLASS foo DEFINITION.\nPUBLIC SECTION.\nMETHODS !m1.\nENDCLASS.\n"
        + "CLASS foo IMPLEMENTATION.\nMETHOD !m2.\nENDMETHOD.\nENDCLASS.";
      expect(run(abap).sort()).to.deep.equal(["Implement method \"m1\"", "Method definition \"m2\" not found"]);
    });

    it("super->constructor is missing", () => {
      const abap = "CLASS foo DEFINITION INHERITING FROM !lcl.\nPUBLIC SECTION.\nMETHODS constructor.\nENDCLASS.\n"
        + "CLASS foo IMPLEMENTATION.\nMETHOD !constructor.\nENDMETHOD.\nENDCLASS.";
      expect(run(abap)).to.deep.equal(["The constructor of a subclass must call SUPER->CONSTRUCTOR"]);
    });

    for (const parameters of ["p = 1 !p = 1", "p = 1 p = 1"]) {
      it("RAISE EVENT, " + parameters, () => {
        const abap = "CLASS foo DEFINITION.\nPUBLIC SECTION.\nEVENTS ev EXPORTING VALUE(p) TYPE i.\nMETHODS m.\nENDCLASS.\n"
          + "CLASS foo IMPLEMENTATION.\nMETHOD m.\nRAISE EVENT ev EXPORTING " + parameters + ".\nENDMETHOD.\nENDCLASS.";
        expect(run(abap)).to.deep.equal(["Event parameter \"P\" is supplied more than once"]);
      });
    }
  });

  describe("not possible behind a selector, or twice", () => {
    for (const abap of ["a = lcl=>!count.", "a = obj->!attr.", "a = row-!a.", "a = ! lcl=>count.", "a = !!lcl=>count.",
      "a = lcl!=>count.", "row = VALUE #( !!b = 1 ).", "CREATE OBJECT obj EXPORTING !!p = a."]) {
      it(abap, () => {
        expect(run(DATA + abap).length).to.equal(1);
      });
    }
  });

});
