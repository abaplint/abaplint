import {Config} from "../../src/config";
import {MemoryFile} from "../../src/files/memory_file";
import {Issue} from "../../src/issue";
import {Registry} from "../../src/registry";
import {ParserError} from "../../src/rules/parser_error";
import {STATEMENT_MAX_OPERATORS, STATEMENT_MAX_TOKENS} from "../../src/abap/2_statements/statement_parser";
import {Unknown} from "../../src/abap/2_statements/statements/_statement";
import {Move} from "../../src/abap/2_statements/statements";
import {ABAPObject} from "../../src/objects/_abap_object";
import {Version} from "../../src/version";
import {testRule} from "./_utils";
import {expect} from "chai";

const tests = [
  {abap: "blah blah.", cnt: 1},
  {abap: "WRITE: / 'abc'.", cnt: 0},
  {abap: "##needed.", cnt: 0},
  {abap: "moo( 'sdf' ).", cnt: 0},
  {abap: "moo( bar ).", cnt: 0},
  {abap: "APPEND NEW lcl_foo( VALUE #( connid = '456') ) TO foos.", cnt: 0},
  {abap: "DEFINE _foo.\nEND-OF-DEFINITION.\n_foo.", cnt: 0},
  {abap: "DEFINE _foo.\nEND-OF-DEFINITION.\n_foo ##CALLED.", cnt: 0},
  {abap: "DEFINE _foo.\nEND-OF-DEFINITION.\n##CALLED _foo.", cnt: 0},
  {abap: "DEFINE _foo.\nEND-OF-DEFINITION.\n_foo bar.", cnt: 0},
  {abap: "ro_alv->get_columns(:\n" +
    ")->get_column( 'TIMESTAMP' )->set_visible( abap_false ),\n" +
    ")->get_column( 'USERNAME' )->set_visible( abap_false ).", cnt: 0},
  {abap: "WRITE.", cnt: 1},
  {abap: `
DATA t_split       TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA c_string_soc  TYPE string.

t_split = VALUE #( ( \`ABC\` ) ( \`123\` ) ( \`XYZ\` ) ).

DO lines( t_split ) TIMES.
  c_string_soc = CONV #(
    LET <split> = t_split[ sy-index ]
        sep     = SWITCH #( sy-index
                              WHEN 1 THEN \`\`
                              ELSE '-' )
    IN c_string_soc && sep && <split> ).
ENDDO.`, cnt: 0},

  {abap: `
  DATA rv_text TYPE string.
  DEFINE _out.
    rv_text = rv_text && &1 && cl_abap_char_utilities=>cr_lf.
  END-OF-DEFINITION.
  _out 'digraph {'.`, cnt: 0},

  {abap: `
DEFINE encrypt_key.
  CLEAR : lv_sas_key, lv_decoded_xstr.
END-OF-DEFINITION.
encrypt_key.`, cnt: 0},

  {abap: `
DEFINE my_makro_1.
  my_makro_2.
END-OF-DEFINITION.
DEFINE my_makro_2.
  my_makro_1.
END-OF-DEFINITION.
my_makro_1.`, cnt: 1},

  {abap: `
DEFINE _foo.
  WRITE 'hello'.
END-OF-DEFINITION.
DEFINE _bar.
  _foo.
END-OF-DEFINITION.
_bar.`, cnt: 0},

  {abap: `
TYPES: BEGIN OF ty_structure,
         field1 TYPE i,
       END OF ty_structure.
TYPES tab TYPE SORTED TABLE OF ty_structure WITH UNIQUE KEY field1.
TYPES: BEGIN OF MESH mesh,
         foo TYPE tab,
       END OF MESH mesh.`, cnt: 0},
];

testRule(tests, ParserError);

async function findIssues(abap: string, version?: Version): Promise<readonly Issue[]> {
  const config = Config.getDefault(version);
  const reg = new Registry(config).addFile(new MemoryFile("zparser_error.prog.abap", abap));
  await reg.parseAsync();
  const rule = new ParserError();
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

describe("Rule: parser_error", () => {
  it("pragma should give error on 700", async () => {
    const issues = await findIssues("foo = 2 ##pragma.", Version.v700);
    expect(issues.length).to.equal(1);
  });

  function operatorChain(operator: string, operators: number): string {
    return "DATA x TYPE string.\nx = a" + ` ${operator} a`.repeat(operators) + ".";
  }

  it("too many && operators, statement too long", async () => {
    const issues = await findIssues(operatorChain("&&", STATEMENT_MAX_OPERATORS + 1));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Statement too long, refactor statement");
  });

  it("too many + operators, statement too long", async () => {
    const issues = await findIssues(operatorChain("+", STATEMENT_MAX_OPERATORS + 1));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Statement too long, refactor statement");
  });

  it("2000 && operators, statement too long, no stack overflow", async () => {
    const issues = await findIssues(operatorChain("&&", 2000));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Statement too long, refactor statement");
  });

  it("2000 + operators, statement too long, no stack overflow", async () => {
    const issues = await findIssues(operatorChain("+", 2000));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Statement too long, refactor statement");
  });

  it("&& operators, just below the limit, parses", async () => {
    const abap = operatorChain("&&", STATEMENT_MAX_OPERATORS);
    const reg = new Registry().addFile(new MemoryFile("zparser_error.prog.abap", abap)).parse();
    expect((reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements()[1].get()).to.be.instanceof(Move);
    expect(await findIssues(abap)).to.have.length(0);
  });

  it("+ operators, just below the limit, parses", async () => {
    const abap = operatorChain("+", STATEMENT_MAX_OPERATORS);
    const reg = new Registry().addFile(new MemoryFile("zparser_error.prog.abap", abap)).parse();
    expect((reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements()[1].get()).to.be.instanceof(Move);
    expect(await findIssues(abap)).to.have.length(0);
  });

  // "DATA x ...\nx = VALUE #( ( 1 ) ( 1 ) ... ).", three tokens per row
  function valueRows(rows: number, last = "( 1 )"): string {
    return "DATA x TYPE STANDARD TABLE OF i WITH EMPTY KEY.\nx = VALUE #(" + " ( 1 )".repeat(rows - 1) + " " + last + " ).";
  }

  it("more tokens than STATEMENT_MAX_TOKENS, statement too long", async () => {
    const abap = valueRows(Math.ceil(STATEMENT_MAX_TOKENS / 3));
    const reg = new Registry().addFile(new MemoryFile("zparser_error.prog.abap", abap)).parse();
    const statement = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements()[1];
    expect(statement.getTokens().length).to.be.greaterThan(STATEMENT_MAX_TOKENS);
    expect(statement.get()).to.be.instanceof(Unknown);
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Statement too long, refactor statement");
  });

  it("more tokens than STATEMENT_MAX_TOKENS, invalid statement, gives up without matching", async () => {
    const abap = valueRows(Math.ceil(STATEMENT_MAX_TOKENS / 3), "( 1 = = )");
    const issues = await findIssues(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Statement too long, refactor statement");
  });

  it("tokens just below STATEMENT_MAX_TOKENS, parses", async () => {
    const abap = valueRows(Math.floor((STATEMENT_MAX_TOKENS - 6) / 3));
    const reg = new Registry().addFile(new MemoryFile("zparser_error.prog.abap", abap)).parse();
    const statement = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements()[1];
    expect(statement.getTokens().length).to.be.within(STATEMENT_MAX_TOKENS - 3, STATEMENT_MAX_TOKENS);
    expect(statement.get()).to.be.instanceof(Move);
    expect(await findIssues(abap)).to.have.length(0);
  });

  it("EXISTS ENDMETHOD", async () => {
    const issues = await findIssues("##EXISTS\nENDMETHOD.");
    expect(issues.length).to.equal(1);
  });

  it("non field symbol, IF result IS ASSIGNED. ENDIF.", async () => {
    const issues = await findIssues("IF result IS ASSIGNED. ENDIF.");
    expect(issues.length).to.equal(2);
  });
});
