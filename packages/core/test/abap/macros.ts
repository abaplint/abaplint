import {expect} from "chai";
import {StatementParser} from "../../src/abap/2_statements/statement_parser";
import * as Statements from "../../src/abap/2_statements/statements";
import {MacroCall, MacroRecursion, Unknown} from "../../src/abap/2_statements/statements/_statement";
import {defaultRelease} from "../../src/version";
import {Lexer} from "../../src/abap/1_lexer/lexer";
import {MemoryFile} from "../../src/files/memory_file";


describe("macros", () => {

  it("uses the class include until a macro is redefined inline", () => {
    const include = new Lexer().run(new MemoryFile("zcl_test.clas.macros.abap", `
DEFINE show_value.
  WRITE &1.
END-OF-DEFINITION.`));
    const main = new Lexer().run(new MemoryFile("zcl_test.clas.abap", `
CLASS zcl_test IMPLEMENTATION.
  METHOD run.
    show_value 'before'.
    DEFINE SHOW_VALUE.
      WRITE 'after'.
    END-OF-DEFINITION.
    show_value.
  ENDMETHOD.
ENDCLASS.`));
    const tests = new Lexer().run(new MemoryFile("zcl_test.clas.testclasses.abap", "show_value 'other'."));
    for (const input of [[include, main, tests], [main, include, tests]]) {
      const results = new StatementParser(defaultRelease).run(input, []);
      const writes = results.flatMap(r => r.statements).filter(s => s.get() instanceof Statements.Write);
      expect(writes.map(w => w.getTokens()[1].getStr())).to.deep.equal(["'before'", "'after'", "'other'"]);
    }
  });

  it("expands nested calls using the definition at the call site", () => {
    const program = new Lexer().run(new MemoryFile("ztest.prog.abap", `
DEFINE show_value.
  WRITE 'one'.
END-OF-DEFINITION.
DEFINE wrapper.
  show_value.
END-OF-DEFINITION.
wrapper.
DEFINE show_value.
  WRITE 'two'.
END-OF-DEFINITION.
wrapper.`));
    const result = new StatementParser(defaultRelease).run([program], [])[0];
    const writes = result.statements.filter(s => s.get() instanceof Statements.Write);
    expect(writes.map(w => w.getTokens()[1].getStr())).to.deep.equal(["'one'", "'two'"]);
  });

  it("keeps a configured global macro opaque", () => {
    const program = new Lexer().run(new MemoryFile("ztest.prog.abap", `
DEFINE show_value.
  WRITE 'ignored'.
END-OF-DEFINITION.
show_value.`));
    const result = new StatementParser(defaultRelease).run([program], ["SHOW_VALUE"])[0];
    expect(result.statements.filter(s => s.get() instanceof MacroCall)).to.have.length(1);
    expect(result.statements.filter(s => s.get() instanceof Statements.Write)).to.have.length(0);
  });

  it("Stupid macro", () => {
    const abap = `
DEFINE _if.
  if foo = bar.
END-OF-DEFINITION.

DEFINE _endif.
  endif.
END-OF-DEFINITION.

_if.
_endif.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacros1.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    expect(result.statements.length).to.equal(10);
  });

  it("no recursion please", () => {
    const abap = `
DEFINE _macro.
  WRITE &1.
END-OF-DEFINITION.
_macro '&1'.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacros1.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    expect(result.statements.length).to.equal(5);
  });

  it("simple macro", () => {
    const abap = `
DEFINE sub.
write foo.
write foo.
write foo.
END-OF-DEFINITION.

FORM moo.
  DATA foo TYPE c LENGTH 1.
  sub.
ENDFORM.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacros3.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    expect(result.statements.filter(s => s.get() instanceof Statements.Write).length).to.equal(3);
  });

  it("expand nested macros", () => {
    const abap = `
DEFINE sub.
write foo.
write foo.
write foo.
END-OF-DEFINITION.

DEFINE top.
sub.
END-OF-DEFINITION.

FORM moo.
  DATA foo TYPE c LENGTH 1.
  top.
ENDFORM.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacros3.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    expect(result.statements.filter(s => s.get() instanceof Statements.Write).length).to.equal(3);
  });

  it("expand nested macros, parameters", () => {
    const abap = `
DEFINE sub.
write &1&2.
END-OF-DEFINITION.

DEFINE top.
sub &1 oo.
END-OF-DEFINITION.

FORM moo.
  DATA foo TYPE c LENGTH 1.
  top f.
ENDFORM.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacros3.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    const writes = result.statements.filter(s => s.get() instanceof Statements.Write);
    expect(writes.length).to.equal(1);
    expect(writes[0].concatTokens()).to.include("write foo");
  });

  it("mutually recursive macros produce MacroRecursion node", () => {
    const abap = `
DEFINE my_makro_1.
  my_makro_2.
END-OF-DEFINITION.
DEFINE my_makro_2.
  my_makro_1.
END-OF-DEFINITION.
my_makro_1.`;
    const lexerResult = new Lexer().run(new MemoryFile("zrecursive.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    const recursion = result.statements.filter(s => s.get() instanceof MacroRecursion);
    expect(recursion.length).to.equal(1);
  });

  it("expand nested macros, parameters 2", () => {
    const abap = `
DEFINE clearit.
  clear &1.
  clear &2.
END-OF-DEFINITION.

DEFINE top.
  clearit field-bar field-foo.
END-OF-DEFINITION.

top.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacros3.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    const clears = result.statements.filter(s => s.get() instanceof Statements.Clear);
    expect(clears.length).to.equal(2);
  });

  it("argument containing dollar followed by quote or backtick", () => {
    const abap = `
DATA foo TYPE string.
DEFINE _set.
  &1 = &2.
END-OF-DEFINITION.
_set foo \` - $\`.
_set foo ' - $'.
_set foo \`$\`.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacrosdollar.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    const moves = result.statements.filter(s => s.get() instanceof Statements.Move);
    expect(moves.map(m => m.getTokens()[2].getStr())).to.deep.equal(["\` - $\`", "' - $'", "\`$\`"]);
  });
  it("macro name with dash, definition and call", () => {
    const abap = `
DEFINE ins-lg.
  WRITE &1.
  WRITE &2.
END-OF-DEFINITION.
ins-lg 'A' 'B'.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacrosdash.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    expect(result.statements.filter(s => s.get() instanceof Unknown).length).to.equal(0);
    expect(result.statements.filter(s => s.get() instanceof MacroCall).length).to.equal(1);
    const writes = result.statements.filter(s => s.get() instanceof Statements.Write);
    expect(writes.map(w => w.getTokens()[1].getStr())).to.deep.equal(["'A'", "'B'"]);
  });

  it("macro name with dash, only the full name is a macro", () => {
    const abap = `
DEFINE ins.
  WRITE &1.
END-OF-DEFINITION.
DEFINE upd-lg.
  WRITE &1.
END-OF-DEFINITION.
ins-lg 'A'.
upd 'A'.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacrosdash2.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    expect(result.statements.filter(s => s.get() instanceof MacroCall).length).to.equal(0);
    expect(result.statements.filter(s => s.get() instanceof Unknown).length).to.equal(2);
  });

  it("chained macro call, expands one call per chain element", () => {
    const abap = `
DEFINE cr.
  CLEAR &1.
  REFRESH &1.
END-OF-DEFINITION.
cr: itab1, itab2, itab3.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacroschain.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    const calls = result.statements.filter(s => s.get() instanceof MacroCall);
    expect(calls.map(c => c.concatTokens())).to.deep.equal(["cr itab1,", "cr itab2,", "cr itab3."]);
    const clears = result.statements.filter(s => s.get() instanceof Statements.Clear);
    expect(clears.map(c => c.getTokens()[1].getStr())).to.deep.equal(["itab1", "itab2", "itab3"]);
    const refreshes = result.statements.filter(s => s.get() instanceof Statements.Refresh);
    expect(refreshes.map(c => c.getTokens()[1].getStr())).to.deep.equal(["itab1", "itab2", "itab3"]);
  });

  it("chained macro call, colon ends the line, next line starts at the column where the name ends", () => {
    // "a" starts in column 9, where "clear_it" ends, it must not be read as part of the macro name
    const abap = `
DEFINE clear_it.
  CLEAR &1.
END-OF-DEFINITION.
clear_it:
        a,
        b.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacroschainnl.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    expect(result.statements.filter(s => s.get() instanceof Unknown).length).to.equal(0);
    expect(result.statements.filter(s => s.get() instanceof MacroCall).length).to.equal(2);
    const clears = result.statements.filter(s => s.get() instanceof Statements.Clear);
    expect(clears.map(c => c.getTokens()[1].getStr())).to.deep.equal(["a", "b"]);
  });

  it("chained macro call inside FORM, colon ends the line", () => {
    const abap = `
FORM foo.
  DEFINE clear_it.
    CLEAR &1.
  END-OF-DEFINITION.
  clear_it:
          a,
          b.
ENDFORM.`;
    const lexerResult = new Lexer().run(new MemoryFile("zmacroschainform.prog.abap", abap));
    const result = new StatementParser(defaultRelease).run([lexerResult], [])[0];
    expect(result.statements.filter(s => s.get() instanceof Unknown).length).to.equal(0);
    expect(result.statements.filter(s => s.get() instanceof MacroCall).length).to.equal(2);
  });

});
