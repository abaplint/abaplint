import {expect} from "chai";
import {ImplementMethods} from "../../src/rules";
import {Registry} from "../../src/registry";
import {Issue} from "../../src/issue";
import {MemoryFile} from "../../src/files/memory_file";
import {testRuleFixSingle} from "./_utils";

async function runMulti(files: {filename: string, contents: string}[]): Promise<Issue[]> {
  const reg = new Registry();
  for (const file of files) {
    reg.addFile(new MemoryFile(file.filename, file.contents));
  }
  await reg.parseAsync();
  let issues: Issue[] = [];
  for (const obj of reg.getObjects()) {
    issues = issues.concat(new ImplementMethods().initialize(reg).run(obj));
  }
  return issues;
}

function testFix(input: string, expected: string) {
  testRuleFixSingle(input, expected, new ImplementMethods());
}

describe("Rules, implement_methods", () => {
  it("interface method with DEFAULT IGNORE, not required", async () => {
    // 7.40 SP08: the interface says an implementation is optional, and a call
    // of an unimplemented one does nothing
    const intf = `INTERFACE zif_foobar PUBLIC.
  METHODS required.
  METHODS optional DEFAULT IGNORE.
ENDINTERFACE.`;
    const clas = `CLASS zcl_foobar DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foobar.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
  METHOD zif_foobar~required.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_foobar.intf.abap", contents: intf},
      {filename: "zcl_foobar.clas.abap", contents: clas}]);
    expect(issues.length).to.equals(0);
  });

  it("interface method with DEFAULT FAIL, not required", async () => {
    // same, except that a call of an unimplemented one raises
    const intf = `INTERFACE zif_foobar PUBLIC.
  METHODS optional DEFAULT FAIL.
ENDINTERFACE.`;
    const clas = `CLASS zcl_foobar DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foobar.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_foobar.intf.abap", contents: intf},
      {filename: "zcl_foobar.clas.abap", contents: clas}]);
    expect(issues.length).to.equals(0);
  });

  it("interface method without the modifier is still required", async () => {
    // the control: without DEFAULT IGNORE the same class must still be told
    const intf = `INTERFACE zif_foobar PUBLIC.
  METHODS optional.
ENDINTERFACE.`;
    const clas = `CLASS zcl_foobar DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foobar.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_foobar.intf.abap", contents: intf},
      {filename: "zcl_foobar.clas.abap", contents: clas}]);
    expect(issues.length).to.equals(1);
  });

  it("DEFAULT IGNORE on one method does not excuse its neighbour", async () => {
    const intf = `INTERFACE zif_foobar PUBLIC.
  METHODS optional DEFAULT IGNORE.
  METHODS required.
ENDINTERFACE.`;
    const clas = `CLASS zcl_foobar DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foobar.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_foobar.intf.abap", contents: intf},
      {filename: "zcl_foobar.clas.abap", contents: clas}]);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("required");
  });

  it("an implemented DEFAULT IGNORE method is fine too", async () => {
    const intf = `INTERFACE zif_foobar PUBLIC.
  METHODS optional DEFAULT IGNORE.
ENDINTERFACE.`;
    const clas = `CLASS zcl_foobar DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foobar.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
  METHOD zif_foobar~optional.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_foobar.intf.abap", contents: intf},
      {filename: "zcl_foobar.clas.abap", contents: clas}]);
    expect(issues.length).to.equals(0);
  });

  it("parser error", async () => {
    const issues = await runMulti([{filename: "cl_foo.clas.abap", contents: "parase error"}]);
    expect(issues.length).to.equals(0);
  });

  it("normal class, no methods", async () => {
    const contents =
    `CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
     ENDCLASS.
     CLASS zcl_foobar IMPLEMENTATION.
     ENDCLASS.`;
    const issues = await runMulti([{filename: "cl_foo.clas.abap", contents}]);
    expect(issues.length).to.equals(0);
  });

  it("normal class, missing implementation", async () => {
    const contents =
    `CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PUBLIC SECTION.
          METHODS foobar.
     ENDCLASS.
     CLASS zcl_foobar IMPLEMENTATION.
     ENDCLASS.`;
    const issues = await runMulti([{filename: "cl_foo.clas.abap", contents}]);
    expect(issues.length).to.equals(1);
  });

  it("normal class, method implemented", async () => {
    const contents =
    `CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
       PUBLIC SECTION.
         METHODS foobar.
     ENDCLASS.
     CLASS zcl_foobar IMPLEMENTATION.
       METHOD foobar.
       ENDMETHOD.
      ENDCLASS.`;
    const issues = await runMulti([{filename: "cl_foo.clas.abap", contents}]);
    expect(issues.length).to.equals(0);
  });

  it("normal class, method implemented, upper case", async () => {
    const contents =
    `CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
       PUBLIC SECTION.
         METHODS foobar.
     ENDCLASS.
     CLASS zcl_foobar IMPLEMENTATION.
       METHOD FOOBAR.
       ENDMETHOD.
      ENDCLASS.`;
    const issues = await runMulti([{filename: "cl_foo.clas.abap", contents}]);
    expect(issues.length).to.equals(0);
  });

  it("abstract method in abstract class", async () => {
    const contents =
    `CLASS zcl_foobar DEFINITION PUBLIC ABSTRACT CREATE PUBLIC.
      PUBLIC SECTION.
        METHODS foobar ABSTRACT.
     ENDCLASS.
     CLASS zcl_foobar IMPLEMENTATION.
     ENDCLASS.`;
    const issues = await runMulti([{filename: "cl_foo.clas.abap", contents}]);
    expect(issues.length).to.equals(0);
  });

  it("abstract method in non-abstract class", async () => {
    const contents =
    `CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
      PUBLIC SECTION.
        METHODS foobar ABSTRACT.
     ENDCLASS.
     CLASS zcl_foobar IMPLEMENTATION.
     ENDCLASS.`;
    const issues = await runMulti([{filename: "cl_foo.clas.abap", contents}]);
    expect(issues.length).to.equals(1);
  });

  it("abstract method, do not implement", async () => {
    const contents = `CLASS zcl_foobar DEFINITION PUBLIC ABSTRACT CREATE PUBLIC.
        PUBLIC SECTION.
          METHODS foobar ABSTRACT.
      ENDCLASS.
      CLASS zcl_foobar IMPLEMENTATION.
        METHOD foobar.
        ENDMETHOD.
      ENDCLASS.`;
    const issues = await runMulti([{filename: "cl_foo.clas.abap", contents}]);
    expect(issues.length).to.equals(1);
  });

  it("global class with local classes", async () => {
    const main = `CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
      ENDCLASS.
      CLASS zcl_foobar IMPLEMENTATION.
      ENDCLASS.`;
    const imp = `CLASS lcl_foo IMPLEMENTATION.
      ENDCLASS.`;
    const def = `CLASS lcl_foo DEFINITION.
      ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zcl_foobar.clas.locals_imp.abap", contents: imp},
      {filename: "zcl_foobar.clas.locals_def.abap", contents: def},
      {filename: "zcl_foobar.clas.abap", contents: main},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("implemented interface not found", async () => {
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PUBLIC SECTION.
          INTERFACES: zif_bar.
      ENDCLASS.
      CLASS zcl_foo IMPLEMENTATION.
      ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zcl_foo.clas.abap", contents: clas}]);
    expect(issues.length).to.equals(1);
  });

  it("implement methods from interface, error, not implemented", async () => {
    const intf = `INTERFACE zif_bar PUBLIC.
        METHODS: foobar.
      ENDINTERFACE.\n`;
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PUBLIC SECTION.
          INTERFACES: zif_bar.
      ENDCLASS.
      CLASS zcl_foo IMPLEMENTATION.
      ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zcl_foo.clas.abap", contents: clas},
      {filename: "zif_bar.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(1);
  });

  it("interface contains syntax error, ignore", async () => {
    const intf = `INTERFsdffsdACE zif_bar PUBLIC.
        METHODS: foobar.
      ENDINTERFACE.\n`;
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PUBLIC SECTION.
          INTERFACES: zif_bar.
      ENDCLASS.
      CLASS zcl_foo IMPLEMENTATION.
      ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zcl_foo.clas.abap", contents: clas},
      {filename: "zif_bar.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(1);
  });

  it("implement methods from interface, implemented", async () => {
    const intf = `INTERFACE zif_bar PUBLIC.
        METHODS: foobar.
      ENDINTERFACE.\n`;
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PUBLIC SECTION.
          INTERFACES: zif_bar.
      ENDCLASS.
      CLASS zcl_foo IMPLEMENTATION.
        METHOD zif_bar~foobar.
        ENDMETHOD.
      ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zcl_foo.clas.abap", contents: clas},
      {filename: "zif_bar.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(0);
  });

  it("implement methods from interface, implemented, upper case", async () => {
    const intf = `INTERFACE zif_bar PUBLIC.
        METHODS: foobar.
      ENDINTERFACE.\n`;
    const clas = `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PUBLIC SECTION.
          INTERFACES: zif_bar.
      ENDCLASS.
      CLASS zcl_foo IMPLEMENTATION.
        METHOD ZIF_BAR~FOOBAR.
        ENDMETHOD.
      ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zcl_foo.clas.abap", contents: clas},
      {filename: "zif_bar.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(0);
  });

  it("implement methods from interface, implemented by ALIAS", async () => {
    const intf =
    `INTERFACE zif_bar PUBLIC.
        METHODS: foobar.
      ENDINTERFACE.\n`;
    const clas =
    `CLASS zcl_foo DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PUBLIC SECTION.
          INTERFACES: zif_bar.
          ALIASES: foobar FOR zif_bar~foobar.
      ENDCLASS.
      CLASS zcl_foo IMPLEMENTATION.
        METHOD foobar.
        ENDMETHOD.
      ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zcl_foo.clas.abap", contents: clas},
      {filename: "zif_bar.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(0);
  });

  it("PROG, local intf and class", async () => {
    const prog = `
    REPORT zfoobar.
    INTERFACE zif_bar.
    ENDINTERFACE.
    CLASS zcl_foo DEFINITION.
      PUBLIC SECTION.
        INTERFACES: zif_bar.
    ENDCLASS.
    CLASS zcl_foo IMPLEMENTATION.
    ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(0);
  });

  it("PROG, local intf and class, partially implemented", async () => {
    const prog = `
    INTERFACE lif_foo.
      METHODS method1.
    ENDINTERFACE.
    CLASS ltcl_bar DEFINITION FOR TESTING.
      PUBLIC SECTION.
        INTERFACES lif_foo PARTIALLY IMPLEMENTED.
    ENDCLASS.
    CLASS ltcl_bar IMPLEMENTATION.
    ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(0);
  });

  it("INTERFACES ABSTRACT METHODS abstract class", async () => {
    const prog = `
INTERFACE lcl_intf.
  METHODS method_name.
ENDINTERFACE.

CLASS lcl_bar DEFINITION ABSTRACT.
  PUBLIC SECTION.
    INTERFACES lcl_intf ABSTRACT METHODS method_name.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(0);
  });

  it("INTERFACES ABSTRACT METHODS non-abstract class", async () => {
    const prog = `
INTERFACE lcl_intf.
  METHODS method_name.
ENDINTERFACE.

CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    INTERFACES lcl_intf ABSTRACT METHODS method_name.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(1);
  });

  it("class, local interface", async () => {
    const locals = `
    INTERFACE lif_abapgit_provider.
    ENDINTERFACE.`;
    const testclasses = `
    CLASS lcl_test DEFINITION.
      PUBLIC SECTION.
        INTERFACES: lif_abapgit_provider.
    ENDCLASS.
    CLASS lcl_test IMPLEMENTATION.
    ENDCLASS.`;
    const main = `
    CLASS zcl_abapgit_res_repos DEFINITION PUBLIC FINAL CREATE PUBLIC.
    ENDCLASS.
    CLASS zcl_abapgit_res_repos IMPLEMENTATION.
    ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zcl_abapgit_res_repos.clas.locals_def.abap", contents: locals},
      {filename: "zcl_abapgit_res_repos.clas.testclasses.abap", contents: testclasses},
      {filename: "zcl_abapgit_res_repos.clas.abap", contents: main},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("PROG, interfaced interface", async () => {
    const prog = `
INTERFACE lif_top.
  METHODS moo.
ENDINTERFACE.

INTERFACE lif_sub.
  INTERFACES lif_top.
ENDINTERFACE.

CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_sub.
ENDCLASS.

CLASS lcl_clas IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(1);
  });

  it("PROG, interfaced interface, fixed", async () => {
    const prog = `
INTERFACE lif_top.
  METHODS moo.
ENDINTERFACE.

INTERFACE lif_sub.
  INTERFACES lif_top.
ENDINTERFACE.

CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_sub.
ENDCLASS.

CLASS lcl_clas IMPLEMENTATION.
  METHOD lif_top~moo.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(0);
  });

  it("PROG, no problems, interfaced interface implemented in super class", async () => {
    const prog = `
INTERFACE lif_top.
  METHODS moo.
ENDINTERFACE.

INTERFACE lif_sub.
  INTERFACES lif_top.
ENDINTERFACE.

CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_top.
ENDCLASS.

CLASS lcl_super IMPLEMENTATION.
  METHOD lif_top~moo.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_clas DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    INTERFACES lif_sub.
ENDCLASS.

CLASS lcl_clas IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(0);
  });

  it("PROG, no problems, interfaced interface abstract in super class inherited by abstract class", async () => {
    const prog = `
INTERFACE lif_top.
  METHODS moo.
ENDINTERFACE.

INTERFACE lif_sub.
  INTERFACES lif_top.
ENDINTERFACE.

CLASS lcl_super DEFINITION ABSTRACT.
  PUBLIC SECTION.
    INTERFACES lif_top ABSTRACT METHODS moo.
ENDCLASS.

CLASS lcl_super IMPLEMENTATION.
ENDCLASS.

CLASS lcl_clas DEFINITION INHERITING FROM lcl_super ABSTRACT.
  PUBLIC SECTION.
    INTERFACES lif_sub.
ENDCLASS.

CLASS lcl_clas IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(0);
  });

  it("ALL METHODS ABSTRACT", async () => {
    const prog = `
INTERFACE lif_bar.
  METHODS m1.
ENDINTERFACE.

CLASS lcl_foo DEFINITION ABSTRACT.
  PUBLIC SECTION.
    INTERFACES lif_bar ALL METHODS ABSTRACT.
ENDCLASS.

CLASS lcl_foo IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(0);
  });

  it("ALIASed in interface", async () => {
    const prog = `
INTERFACE lif_writer.
  METHODS stringify.
ENDINTERFACE.

INTERFACE lif_json.
  INTERFACES lif_writer.
  ALIASES stringify FOR lif_writer~stringify.
ENDINTERFACE.

CLASS lcl_json DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_json.
ENDCLASS.

CLASS lcl_json IMPLEMENTATION.
  METHOD lif_json~stringify.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(0);
  });

  it("normal class, quickfix", async () => {
    const abap = `CLASS zcl_foobar DEFINITION.
  PUBLIC SECTION.
    METHODS foobar.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
ENDCLASS.`;

    const expected = `CLASS zcl_foobar DEFINITION.
  PUBLIC SECTION.
    METHODS foobar.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
  METHOD foobar.
    RETURN. " todo, implement method
  ENDMETHOD.
ENDCLASS.`;
    testFix(abap, expected);
  });

  it("ALIASes, should be case insensitive", async () => {
    const prog = `
INTERFACE top.
  METHODS get_parameter_list IMPORTING int TYPE i.
ENDINTERFACE.

INTERFACE sub.
  INTERFACES top.
  ALIASES get_parameter_list FOR TOP~get_parameter_list.
ENDINTERFACE.

CLASS clas DEFINITION.
  PUBLIC SECTION.
    INTERFACES sub.
ENDCLASS.
CLASS clas IMPLEMENTATION.
  METHOD sub~get_parameter_list.
    WRITE int.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  describe("alias for an alias declared in an interface", () => {
    const interfaces = [
      {filename: "zif_a.intf.abap", contents: `INTERFACE zif_a PUBLIC.
  METHODS m.
ENDINTERFACE.`},
      {filename: "zif_c.intf.abap", contents: `INTERFACE zif_c PUBLIC.
  INTERFACES zif_a.
  ALIASES cm FOR zif_a~m.
ENDINTERFACE.`}];

    const zcl = (method: string) => ({filename: "zcl_foo.clas.abap", contents: `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_c.
    ALIASES am FOR zif_c~cm.
    ALIASES again FOR zif_a~m.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
${method === "" ? "" : `  METHOD ${method}.
  ENDMETHOD.`}
ENDCLASS.`});

    for (const method of ["am", "again", "AM", "zif_c~cm", "zif_a~m"]) {
      it("ok, METHOD " + method, async () => {
        const issues = await runMulti([...interfaces, zcl(method)]);
        expect(issues.map(i => i.getMessage())).to.deep.equal([]);
      });
    }

    it("not implemented", async () => {
      const issues = await runMulti([...interfaces, zcl("")]);
      expect(issues.map(i => i.getMessage())).to.deep.equal([`Implement method "m" from interface "zif_a"`]);
    });

    const redefinitions = [["am", "am"], ["am", "zif_a~m"], ["zif_a~m", "am"], ["zif_a~m", "zif_c~cm"], ["zif_c~cm", "am"]];
    for (const [redefined, method] of redefinitions) {
      it("ok, METHODS " + redefined + " REDEFINITION, METHOD " + method, async () => {
        const issues = await runMulti([...interfaces, zcl("am"), {filename: "zcl_sub.clas.abap", contents: `
CLASS zcl_sub DEFINITION PUBLIC INHERITING FROM zcl_foo.
  PUBLIC SECTION.
    METHODS ${redefined} REDEFINITION.
ENDCLASS.
CLASS zcl_sub IMPLEMENTATION.
  METHOD ${method}.
  ENDMETHOD.
ENDCLASS.`}]);
        expect(issues.map(i => i.getMessage())).to.deep.equal([]);
      });
    }
  });

  describe("redefined through an ALIAS of the super class, #1561", () => {
    const interfaces = `
INTERFACE lif_repo.
  METHODS has_remote_source.
ENDINTERFACE.

INTERFACE lif_online.
  INTERFACES lif_repo.
  ALIASES has_remote_source FOR lif_repo~has_remote_source.
ENDINTERFACE.

CLASS lcl_repo DEFINITION ABSTRACT.
  PUBLIC SECTION.
    INTERFACES lif_repo ABSTRACT METHODS has_remote_source.
    ALIASES has_remote_source FOR lif_repo~has_remote_source.
ENDCLASS.
CLASS lcl_repo IMPLEMENTATION.
ENDCLASS.`;

    it("redefined, ok", async () => {
      const prog = interfaces + `
CLASS lcl_online DEFINITION INHERITING FROM lcl_repo.
  PUBLIC SECTION.
    INTERFACES lif_online.
    METHODS has_remote_source REDEFINITION.
ENDCLASS.
CLASS lcl_online IMPLEMENTATION.
  METHOD has_remote_source.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
      const issues = await runMulti([{filename: "zfoobar.prog.abap", contents: prog}]);
      expect(issues.length).to.equal(0);
    });

    it("alias two super classes up, ok", async () => {
      const prog = interfaces + `
CLASS lcl_middle DEFINITION ABSTRACT INHERITING FROM lcl_repo.
ENDCLASS.
CLASS lcl_middle IMPLEMENTATION.
ENDCLASS.

CLASS lcl_online DEFINITION INHERITING FROM lcl_middle.
  PUBLIC SECTION.
    INTERFACES lif_online.
    METHODS has_remote_source REDEFINITION.
ENDCLASS.
CLASS lcl_online IMPLEMENTATION.
  METHOD has_remote_source.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
      const issues = await runMulti([{filename: "zfoobar.prog.abap", contents: prog}]);
      expect(issues.length).to.equal(0);
    });

    it("not redefined, error", async () => {
      const prog = interfaces + `
CLASS lcl_online DEFINITION INHERITING FROM lcl_repo.
  PUBLIC SECTION.
    INTERFACES lif_online.
ENDCLASS.
CLASS lcl_online IMPLEMENTATION.
ENDCLASS.`;
      const issues = await runMulti([{filename: "zfoobar.prog.abap", contents: prog}]);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.equal(`Implement method "has_remote_source" from interface "lif_repo"`);
    });

    it("redefined under the interface name, implemented under the alias, ok", async () => {
      const prog = interfaces + `
CLASS lcl_online DEFINITION INHERITING FROM lcl_repo.
  PUBLIC SECTION.
    METHODS lif_repo~has_remote_source REDEFINITION.
ENDCLASS.
CLASS lcl_online IMPLEMENTATION.
  METHOD has_remote_source.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
      const issues = await runMulti([{filename: "zfoobar.prog.abap", contents: prog}]);
      expect(issues.length).to.equal(0);
    });

    it("redefined under the interface name, alias two super classes up, ok", async () => {
      const prog = interfaces + `
CLASS lcl_middle DEFINITION ABSTRACT INHERITING FROM lcl_repo.
ENDCLASS.
CLASS lcl_middle IMPLEMENTATION.
ENDCLASS.

CLASS lcl_online DEFINITION INHERITING FROM lcl_middle.
  PUBLIC SECTION.
    METHODS lif_repo~has_remote_source REDEFINITION.
ENDCLASS.
CLASS lcl_online IMPLEMENTATION.
  METHOD has_remote_source.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
      const issues = await runMulti([{filename: "zfoobar.prog.abap", contents: prog}]);
      expect(issues.length).to.equal(0);
    });

    it("redefined under the interface name, not implemented, error", async () => {
      const prog = interfaces + `
CLASS lcl_online DEFINITION INHERITING FROM lcl_repo.
  PUBLIC SECTION.
    METHODS lif_repo~has_remote_source REDEFINITION.
ENDCLASS.
CLASS lcl_online IMPLEMENTATION.
ENDCLASS.`;
      const issues = await runMulti([{filename: "zfoobar.prog.abap", contents: prog}]);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.equal(`Implement method "lif_repo~has_remote_source"`);
    });

    it("redefined under the interface name, global classes, ok", async () => {
      const intf = `INTERFACE zif_kpi PUBLIC.
  METHODS count RETURNING VALUE(result) TYPE i.
ENDINTERFACE.`;
      const base = `CLASS zcl_base DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_kpi.
    ALIASES count FOR zif_kpi~count.
ENDCLASS.
CLASS zcl_base IMPLEMENTATION.
  METHOD count.
    result = 1.
  ENDMETHOD.
ENDCLASS.`;
      const sub = `CLASS zcl_sub DEFINITION PUBLIC INHERITING FROM zcl_base FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS zif_kpi~count REDEFINITION.
ENDCLASS.
CLASS zcl_sub IMPLEMENTATION.
  METHOD count.
    result = 2.
  ENDMETHOD.
ENDCLASS.`;
      const issues = await runMulti([
        {filename: "zif_kpi.intf.abap", contents: intf},
        {filename: "zcl_base.clas.abap", contents: base},
        {filename: "zcl_sub.clas.abap", contents: sub}]);
      expect(issues.length).to.equal(0);
    });
  });

  it("ALIASes and super class", async () => {
    const prog = `
INTERFACE lif_entity.
  METHODS get_foo.
ENDINTERFACE.

INTERFACE lif_request.
  INTERFACES lif_entity.
  ALIASES get_foo FOR lif_entity~get_foo.
ENDINTERFACE.

CLASS lcl_entity DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_entity.
ENDCLASS.

CLASS lcl_entity IMPLEMENTATION.
  METHOD lif_entity~get_foo.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_entity.
  PUBLIC SECTION.
    INTERFACES lif_request.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("no class implementations needed", async () => {
    const prog = `
CLASS zcl_mockup_loader_stub_base DEFINITION.
ENDCLASS.

CLASS lcl_mockup_loader_stub_final DEFINITION FINAL
  INHERITING FROM zcl_mockup_loader_stub_base.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("no class implementations needed, simple", async () => {
    const prog = `
CLASS zcl_mockup_loader_stub_base DEFINITION.
ENDCLASS.
`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("single include, no main program", async () => {
    const prog = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_bar.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.`;

    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>ZINCLINTF</NAME>
    <SUBC>I</SUBC>
    <RLOAD>E</RLOAD>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
   <TPOOL>
    <item>
     <ID>R</ID>
     <ENTRY>include</ENTRY>
     <LENGTH>7</LENGTH>
    </item>
   </TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = await runMulti([
      {filename: "zinclintf.prog.abap", contents: prog},
      {filename: "zinclintf.prog.xml", contents: xml},
    ]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, redefinition of abstract method", async () => {
    const prog = `
CLASS lcl_abstract DEFINITION ABSTRACT.
  PUBLIC SECTION.
    METHODS abs ABSTRACT.
ENDCLASS.
CLASS lcl_abstract IMPLEMENTATION.
ENDCLASS.

CLASS lcl_redef DEFINITION INHERITING FROM lcl_abstract.
  PUBLIC SECTION.
    METHODS abs REDEFINITION.
ENDCLASS.
CLASS lcl_redef IMPLEMENTATION.
  METHOD abs.
  ENDMETHOD.
ENDCLASS.
`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, redefinition of abstract method via interface", async () => {
    const prog = `
INTERFACE lif.
  METHODS ABS.
ENDINTERFACE.

CLASS lcl_abstract DEFINITION abstract.
  PUBLIC SECTION.
    INTERFACES lif abstract METHODS abs.
ENDCLASS.
CLASS lcl_abstract IMPLEMENTATION.
ENDCLASS.

CLASS lcl_redef DEFINITION INHERITING FROM lcl_abstract.
  PUBLIC SECTION.
    METHODS lif~abs redefinition.
ENDCLASS.
CLASS lcl_redef IMPLEMENTATION.
  METHOD lif~abs.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zfoobar.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("local interface shadows global interface with the same name", async () => {
    const intf = `INTERFACE zif_x PUBLIC.
  METHODS global_only.
ENDINTERFACE.`;
    const prog = `REPORT zprog.
INTERFACE zif_x.
  METHODS local_only.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD zif_x~local_only.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_x.intf.abap", contents: intf},
      {filename: "zprog.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("local interface shadows global interface, local method not implemented", async () => {
    const intf = `INTERFACE zif_x PUBLIC.
  METHODS global_only.
ENDINTERFACE.`;
    const prog = `REPORT zprog.
INTERFACE zif_x.
  METHODS local_only.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_x.intf.abap", contents: intf},
      {filename: "zprog.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("local_only");
  });

  it("local class implementing global interface, not implemented", async () => {
    const intf = `INTERFACE zif_x PUBLIC.
  METHODS global_only.
ENDINTERFACE.`;
    const prog = `REPORT zprog.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_x.intf.abap", contents: intf},
      {filename: "zprog.prog.abap", contents: prog}]);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("global_only");
  });

  it("local class implementing global interface, implemented", async () => {
    const intf = `INTERFACE zif_x PUBLIC.
  METHODS global_only.
ENDINTERFACE.`;
    const prog = `REPORT zprog.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD zif_x~global_only.
  ENDMETHOD.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_x.intf.abap", contents: intf},
      {filename: "zprog.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("class pool, local interface in testclasses does not shadow global interface used in locals", async () => {
    const intf = `INTERFACE zif_x PUBLIC.
  METHODS global_only.
ENDINTERFACE.`;
    const def = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_x.
ENDCLASS.`;
    const imp = `
CLASS lcl IMPLEMENTATION.
  METHOD zif_x~global_only.
  ENDMETHOD.
ENDCLASS.`;
    const testclasses = `
INTERFACE zif_x.
  METHODS local_only.
ENDINTERFACE.`;
    const main = `
CLASS zcl_x DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS zcl_x IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_x.intf.abap", contents: intf},
      {filename: "zcl_x.clas.locals_def.abap", contents: def},
      {filename: "zcl_x.clas.locals_imp.abap", contents: imp},
      {filename: "zcl_x.clas.testclasses.abap", contents: testclasses},
      {filename: "zcl_x.clas.abap", contents: main}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("class pool, local interface in locals_def shadows global interface used in locals_imp", async () => {
    const intf = `INTERFACE zif_x PUBLIC.
  METHODS global_only.
ENDINTERFACE.`;
    const def = `
INTERFACE zif_x.
  METHODS local_only.
ENDINTERFACE.`;
    const imp = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD zif_x~local_only.
  ENDMETHOD.
ENDCLASS.`;
    const main = `
CLASS zcl_x DEFINITION PUBLIC FINAL CREATE PUBLIC.
ENDCLASS.
CLASS zcl_x IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_x.intf.abap", contents: intf},
      {filename: "zcl_x.clas.locals_def.abap", contents: def},
      {filename: "zcl_x.clas.locals_imp.abap", contents: imp},
      {filename: "zcl_x.clas.abap", contents: main}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("interface reached via two implemented interfaces, report missing method once", async () => {
    const unit = `INTERFACE zif_unit PUBLIC.
  METHODS lock.
ENDINTERFACE.`;
    const a = `INTERFACE zif_a PUBLIC.
  INTERFACES zif_unit.
ENDINTERFACE.`;
    const b = `INTERFACE zif_b PUBLIC.
  INTERFACES zif_unit.
ENDINTERFACE.`;
    const clas = `CLASS zcl_foobar DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_a.
    INTERFACES zif_b.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
ENDCLASS.`;
    const issues = await runMulti([
      {filename: "zif_unit.intf.abap", contents: unit},
      {filename: "zif_a.intf.abap", contents: a},
      {filename: "zif_b.intf.abap", contents: b},
      {filename: "zcl_foobar.clas.abap", contents: clas}]);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equals("Implement method \"lock\" from interface \"zif_unit\"");
  });


  describe("INTERFACES, abstract methods of included interfaces", () => {
    const interfaces = `
INTERFACE lif_a.
  METHODS m.
ENDINTERFACE.
INTERFACE lif_c.
  INTERFACES lif_a.
  ALIASES cm FOR lif_a~m.
ENDINTERFACE.
INTERFACE lif_d.
  INTERFACES lif_c.
  ALIASES dm FOR lif_c~cm.
ENDINTERFACE.
INTERFACE lif_e.
  INTERFACES lif_a.
  METHODS e.
  ALIASES em FOR lif_a~m.
ENDINTERFACE.
INTERFACE lif_f.
  INTERFACES lif_a.
  METHODS m.
ENDINTERFACE.
`;

    const run = async (definition: string, method = "", sub = "") => {
      const contents = `${interfaces}
CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    ${definition}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  ${method === "" ? "" : `METHOD ${method}.
  ENDMETHOD.`}
ENDCLASS.
${sub === "" ? "" : `CLASS lsub DEFINITION ABSTRACT INHERITING FROM lcl.
  PUBLIC SECTION.
    ${sub}
ENDCLASS.
CLASS lsub IMPLEMENTATION.
ENDCLASS.`}`;
      const issues = await runMulti([{filename: "zfoobar.prog.abap", contents}]);
      return issues.map(i => i.getMessage());
    };

    const missingM = `Implement method "m" from interface "lif_a"`;

    const tests: {definition: string, method?: string, sub?: string, expected?: string[]}[] = [
      {definition: "INTERFACES lif_c ABSTRACT METHODS cm."},
      {definition: "INTERFACES lif_c ABSTRACT METHODS lif_a~m."},
      {definition: "INTERFACES lif_c ALL METHODS ABSTRACT."},
      {definition: "INTERFACES lif_c.", expected: [missingM]},
      {definition: "INTERFACES lif_e ABSTRACT METHODS e em."},
      {definition: "INTERFACES lif_e ABSTRACT METHODS e.", expected: [missingM]},
      {definition: "INTERFACES lif_e ABSTRACT METHODS e.", method: "lif_a~m"},
      {definition: "INTERFACES lif_e ABSTRACT METHODS em.", expected: [`Implement method "e" from interface "lif_e"`]},
      // lif_f has a method m of its own
      {definition: "INTERFACES lif_f ABSTRACT METHODS m.", expected: [missingM]},
      {definition: "INTERFACES lif_f ABSTRACT METHODS lif_a~m.", expected: [`Implement method "m" from interface "lif_f"`]},
      {definition: "INTERFACES lif_f ABSTRACT METHODS m lif_a~m."},
      // more than one INTERFACES statement
      {definition: "INTERFACES lif_a.\n    INTERFACES lif_c ABSTRACT METHODS cm."},
      {definition: "INTERFACES lif_c ABSTRACT METHODS cm.\n    INTERFACES lif_a."},
      {definition: "INTERFACES lif_a ABSTRACT METHODS m.\n    INTERFACES lif_c."},
      {definition: "INTERFACES lif_c ALL METHODS ABSTRACT.\n    INTERFACES lif_a."},
      {definition: "INTERFACES lif_c.\n    INTERFACES lif_d ABSTRACT METHODS dm."},
      {definition: "INTERFACES lif_c.\n    INTERFACES lif_d ABSTRACT METHODS lif_a~m.", expected: [missingM]},
      {definition: "INTERFACES lif_c.\n    INTERFACES lif_d ABSTRACT METHODS lif_c~cm.", expected: [missingM]},
      {definition: "INTERFACES lif_c.\n    INTERFACES lif_a ABSTRACT METHODS m.", expected: [missingM]},
      {definition: "INTERFACES lif_a.\n    INTERFACES lif_c ALL METHODS ABSTRACT.", expected: [missingM]},
      // abstract in the super class
      {definition: "INTERFACES lif_c ABSTRACT METHODS cm.", sub: "INTERFACES lif_a."},
      {definition: "INTERFACES lif_c ABSTRACT METHODS cm.", sub: "INTERFACES lif_d."},
      {definition: "INTERFACES lif_a ALL METHODS ABSTRACT.", sub: "INTERFACES lif_c."},
    ];

    for (const t of tests) {
      const title = [t.definition.replace(/\s+/g, " "), t.method, t.sub].filter(p => p !== undefined).join(", ");
      it(title, async () => {
        expect(await run(t.definition, t.method, t.sub)).to.deep.equal(t.expected ?? []);
      });
    }
  });

  describe("REDEFINITION of a method with DEFAULT IGNORE or DEFAULT FAIL", () => {
    const run = async (redefinitions: string, options: {method?: string, noImplementation?: boolean, superInterfaces?: string} = {}) => {
      const contents = `REPORT zfoobar.
INTERFACE lif.
  METHODS opt DEFAULT IGNORE.
  METHODS fail DEFAULT FAIL.
  METHODS req.
ENDINTERFACE.
INTERFACE lif_outer.
  INTERFACES lif.
  ALIASES outer_opt FOR lif~opt.
  ALIASES outer_req FOR lif~req.
ENDINTERFACE.
CLASS lcl_super DEFINITION ABSTRACT.
  PUBLIC SECTION.
    ${options.superInterfaces ?? "INTERFACES lif_outer."}
    ALIASES a_opt FOR lif~opt.
    ALIASES a_fail FOR lif~fail.
    ALIASES a_req FOR lif~req.
    METHODS opt.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
  METHOD lif~req.
  ENDMETHOD.
  METHOD opt.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    ${redefinitions}
ENDCLASS.
${options.noImplementation ? "" : `CLASS lcl_sub IMPLEMENTATION.
  ${options.method ? `METHOD ${options.method}.
  ENDMETHOD.` : ""}
ENDCLASS.`}`;
      const issues = await runMulti([{filename: "zfoobar.prog.abap", contents}]);
      return issues.map(i => i.getMessage());
    };

    const optional = [
      "METHODS lif~opt REDEFINITION.",
      "METHODS lif~fail REDEFINITION.",
      "METHODS LIF~OPT FINAL REDEFINITION.",
      "METHODS a_opt REDEFINITION.",
      "METHODS a_fail REDEFINITION.",
      "METHODS lif_outer~outer_opt REDEFINITION.",
    ];
    for (const o of optional) {
      it(o + " needs no implementation", async () => {
        expect(await run(o)).to.deep.equal([]);
      });
    }

    it("one of two implemented", async () => {
      const both = "METHODS lif~opt REDEFINITION.\n    METHODS lif~fail REDEFINITION.";
      expect(await run(both, {method: "lif~opt"})).to.deep.equal([]);
    });

    it("abstract in the super class", async () => {
      const superInterfaces = "INTERFACES lif ABSTRACT METHODS opt fail.";
      const both = "METHODS lif~opt REDEFINITION.\n    METHODS lif~fail REDEFINITION.";
      expect(await run(both, {superInterfaces})).to.deep.equal([]);
    });

    // "opt" is a method of the class itself, not the one of the interface
    for (const name of ["lif~req", "a_req", "lif_outer~outer_req", "opt"]) {
      it(name + " without a default needs an implementation", async () => {
        expect(await run(`METHODS ${name} REDEFINITION.`)).to.deep.equal([`Implement method "${name}"`]);
      });
    }

    it("the implementation part of the class is still required", async () => {
      expect(await run("METHODS lif~opt REDEFINITION.", {noImplementation: true}))
        .to.deep.equal([`Class implementation for "lcl_sub" not found`]);
    });

    it("global interface and classes", async () => {
      const issues = await runMulti([
        {filename: "zif_foobar.intf.abap", contents: `INTERFACE zif_foobar PUBLIC.
  METHODS opt DEFAULT IGNORE.
  METHODS req.
ENDINTERFACE.`},
        {filename: "zcl_super.clas.abap", contents: `CLASS zcl_super DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_foobar.
ENDCLASS.
CLASS zcl_super IMPLEMENTATION.
  METHOD zif_foobar~req.
  ENDMETHOD.
ENDCLASS.`},
        {filename: "zcl_sub.clas.abap", contents: `CLASS zcl_sub DEFINITION PUBLIC INHERITING FROM zcl_super CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS zif_foobar~opt REDEFINITION.
    METHODS zif_foobar~req REDEFINITION.
ENDCLASS.
CLASS zcl_sub IMPLEMENTATION.
ENDCLASS.`},
      ]);
      expect(issues.map(i => i.getMessage())).to.deep.equal([`Implement method "zif_foobar~req"`]);
    });
  });

  describe("abstract methods inherited from super classes", () => {
    const clas = (name: string, options: {additions?: string, definition?: string, methods?: string[], noImplementation?: boolean}) => {
      const definition = `CLASS ${name} DEFINITION${options.additions ? " " + options.additions : ""}.
  PUBLIC SECTION.
    ${options.definition ?? ""}
ENDCLASS.
`;
      return options.noImplementation ? definition : definition + `CLASS ${name} IMPLEMENTATION.
${(options.methods ?? []).map(m => `  METHOD ${m}.\n  ENDMETHOD.\n`).join("")}ENDCLASS.
`;
    };
    const run = async (...parts: string[]) => {
      return runMulti([{filename: "zfoo.prog.abap", contents: "REPORT zfoo.\n" + parts.join("")}]);
    };
    const messages = (issues: Issue[]) => issues.map(i => i.getMessage());

    const base = clas("lcl_base", {
      additions: "ABSTRACT",
      definition: "METHODS execute ABSTRACT.\n    METHODS other.",
      methods: ["other"],
    });
    // only a definition, all the methods are abstract
    const pure = clas("lcl_base", {additions: "ABSTRACT", definition: "METHODS execute ABSTRACT.", noImplementation: true});
    const missing = `Implement abstract method "execute" from class "lcl_base"`;
    const inherit = "INHERITING FROM lcl_base";

    it("not redefined, one issue at the class implementation", async () => {
      const issues = await run(base, clas("lcl_sub", {additions: inherit, definition: "METHODS other REDEFINITION.", methods: ["other"]}));
      expect(messages(issues)).to.deep.equal([missing]);
      expect(issues[0].getStart().getRow()).to.equal(15);
    });

    it("no methods and no implementation, issue at the definition", async () => {
      const issues = await run(base, clas("lcl_sub", {additions: inherit, noImplementation: true}));
      expect(messages(issues)).to.deep.equal([missing]);
      expect(issues[0].getStart().getRow()).to.equal(11);
    });

    it("super class without implementation part", async () => {
      expect(messages(await run(pure, clas("lcl_sub", {additions: inherit})))).to.deep.equal([missing]);
    });

    for (const noImplementation of [true, false]) {
      it("two levels up, middle class without implementation part: " + noImplementation, async () => {
        const issues = await run(pure,
                                 clas("lcl_mid", {additions: inherit + " ABSTRACT", noImplementation}),
                                 clas("lcl_sub", {additions: "INHERITING FROM lcl_mid"}));
        expect(messages(issues)).to.deep.equal([missing]);
      });
    }

    it("redefined in the class, different case, ok", async () => {
      const issues = await run(base, clas("lcl_sub", {
        additions: "INHERITING FROM LCL_BASE", definition: "METHODS EXECUTE REDEFINITION.", methods: ["Execute"]}));
      expect(messages(issues)).to.deep.equal([]);
    });

    it("implemented in the middle class, ok", async () => {
      const issues = await run(base,
                               clas("lcl_mid", {additions: inherit + " ABSTRACT", definition: "METHODS execute REDEFINITION.", methods: ["execute"]}),
                               clas("lcl_sub", {additions: "INHERITING FROM lcl_mid"}));
      expect(messages(issues)).to.deep.equal([]);
    });

    it("abstract sub class, ok", async () => {
      expect(messages(await run(base, clas("lcl_sub", {additions: inherit + " ABSTRACT"})))).to.deep.equal([]);
    });

    it("unknown super class, ok", async () => {
      expect(messages(await run(clas("lcl_sub", {additions: "INHERITING FROM lcl_unknown"})))).to.deep.equal([]);
    });

    it("redefinition without implementation, reported once", async () => {
      const issues = await run(base, clas("lcl_sub", {additions: inherit, definition: "METHODS execute REDEFINITION."}));
      expect(messages(issues)).to.deep.equal([`Implement method "execute"`]);
    });

    it("cyclic inheritance", async () => {
      const intf = `INTERFACE lif.
  METHODS m.
ENDINTERFACE.
`;
      const issues = await run(intf,
                               clas("lcl_a", {additions: "INHERITING FROM lcl_b ABSTRACT", definition: "METHODS execute ABSTRACT."}),
                               clas("lcl_b", {additions: "INHERITING FROM lcl_a", definition: "INTERFACES lif."}));
      expect(messages(issues)).to.deep.equal([
        `Implement method "m" from interface "lif"`,
        `Implement abstract method "execute" from class "lcl_a"`,
      ]);
    });

    describe("global classes", () => {
      const zbase = {filename: "zcl_base.clas.abap", contents: clas("zcl_base", {
        additions: "PUBLIC ABSTRACT", definition: "METHODS execute ABSTRACT."})};
      const zsub = clas("zcl_sub", {additions: "PUBLIC INHERITING FROM zcl_base"});
      const zmissing = `Implement abstract method "execute" from class "zcl_base"`;

      it("not implemented", async () => {
        expect(messages(await runMulti([zbase, {filename: "zcl_sub.clas.abap", contents: zsub}]))).to.deep.equal([zmissing]);
      });

      it("local class inheriting from global class", async () => {
        const contents = "REPORT zfoo.\n" + clas("lcl_sub", {additions: "INHERITING FROM zcl_base"});
        expect(messages(await runMulti([zbase, {filename: "zfoo.prog.abap", contents}]))).to.deep.equal([zmissing]);
      });

      it("local class with the same name as the global super class", async () => {
        const issues = await runMulti([
          zbase,
          {filename: "zcl_sub.clas.abap", contents: zsub},
          {filename: "zcl_sub.clas.locals_imp.abap", contents: clas("zcl_base", {})},
        ]);
        expect(messages(issues)).to.deep.equal([zmissing]);
      });
    });

    describe("abstract via INTERFACES", () => {
      const intf = `INTERFACE lif.
  METHODS m.
  METHODS n.
  METHODS opt DEFAULT IGNORE.
ENDINTERFACE.
INTERFACE lif_outer.
  INTERFACES lif.
ENDINTERFACE.
`;
      const abs = (definition: string, methods: string[] = []) => clas("lcl_base", {additions: "ABSTRACT", definition, methods});
      const m = `Implement abstract method "lif~m" from class "lcl_base"`;
      const n = `Implement abstract method "lif~n" from class "lcl_base"`;
      const some = abs("INTERFACES lif ABSTRACT METHODS m.\n    ALIASES a_m FOR lif~m.", ["lif~n"]);

      it("ABSTRACT METHODS, not implemented", async () => {
        expect(messages(await run(intf, some, clas("lcl_sub", {additions: inherit})))).to.deep.equal([m]);
      });

      it("ALL METHODS ABSTRACT, optional method not required", async () => {
        const issues = await run(intf, abs("INTERFACES lif ALL METHODS ABSTRACT."), clas("lcl_sub", {additions: inherit}));
        expect(messages(issues)).to.deep.equal([m, n]);
      });

      it("ALL METHODS ABSTRACT, nested interface", async () => {
        const issues = await run(intf, abs("INTERFACES lif_outer ALL METHODS ABSTRACT."), clas("lcl_sub", {additions: inherit}));
        expect(messages(issues)).to.deep.equal([m, n]);
      });

      for (const redefined of ["lif~m", "a_m"]) {
        for (const method of ["LIF~M", "a_m"]) {
          it(`METHODS ${redefined} REDEFINITION, METHOD ${method}, ok`, async () => {
            const issues = await run(intf, some, clas("lcl_sub", {
              additions: inherit, definition: `METHODS ${redefined} REDEFINITION.`, methods: [method]}));
            expect(messages(issues)).to.deep.equal([]);
          });
        }
      }

      it("interface repeated in the class, reported once", async () => {
        const issues = await run(intf, some, clas("lcl_sub", {additions: inherit, definition: "INTERFACES lif."}));
        expect(messages(issues)).to.deep.equal([`Implement method "m" from interface "lif"`]);
      });

      it("already implemented above the class with the addition, ok", async () => {
        const issues = await run(intf,
                                 clas("lcl_top", {definition: "INTERFACES lif.", methods: ["lif~m", "lif~n"]}),
                                 clas("lcl_base", {
                                   additions: "INHERITING FROM lcl_top ABSTRACT", definition: "INTERFACES lif_outer ALL METHODS ABSTRACT."}),
                                 clas("lcl_sub", {additions: inherit}));
        expect(messages(issues)).to.deep.equal([]);
      });
    });

    describe("quickfix", () => {
      for (const section of ["PUBLIC", "PROTECTED"]) {
        it(section, () => {
          const start = `CLASS lcl_base DEFINITION ABSTRACT.
  ${section} SECTION.
    METHODS execute ABSTRACT.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl_base.
  ${section} SECTION.`;
          testFix(`${start}
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.`, `${start}
    METHODS execute REDEFINITION.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
  METHOD execute.
    RETURN. " todo, implement method
  ENDMETHOD.
ENDCLASS.`);
        });
      }

      it("no fix if the section is missing", async () => {
        const issues = await run(pure, `CLASS lcl_sub DEFINITION ${inherit}.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.`);
        expect(messages(issues)).to.deep.equal([missing]);
        expect(issues[0].getDefaultFix()).to.equal(undefined);
      });
    });
  });

});
