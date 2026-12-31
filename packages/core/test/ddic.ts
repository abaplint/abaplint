import {expect} from "chai";
import {DDIC} from "../src/ddic";
import {MemoryFile} from "../src/files/memory_file";
import {Registry} from "../src/registry";
import {DataDefinition, Program} from "../src/objects";
import {SyntaxLogic} from "../src/abap/5_syntax/syntax";
import {IRegistryLookup} from "../src/_iregistry";
import {CDSCheckSyntax} from "../src/rules/cds_check_syntax";

function view(objectName: string, definitionName: string, sqlViewName?: string): MemoryFile {
  const annotation = sqlViewName ? `@AbapCatalog.sqlViewName: '${sqlViewName}'\n` : "";
  return new MemoryFile(`${objectName}.ddls.asddls`,
                        `${annotation}define view ${definitionName} as select from mara { key matnr as Id }`);
}

function extension(objectName: string, extended: string): MemoryFile {
  return new MemoryFile(`${objectName}.ddls.asddls`, `extend view entity ${extended} with { ${extended}.Foo }`);
}

/** name of the object found */
function find(reg: IRegistryLookup, name: string | undefined): string | undefined {
  return new DDIC(reg).lookupDDLS(name)?.object.getName();
}

/** number of times the data definitions are visited while running */
function countScans(reg: IRegistryLookup, run: () => void): number {
  let scans = 0;
  const original = reg.getObjectsByType.bind(reg);
  reg.getObjectsByType = (type) => {
    scans += type === "DDLS" ? 1 : 0;
    return original(type);
  };
  run();
  reg.getObjectsByType = original;
  return scans;
}

describe("DDIC", () => {

  describe("lookupDDLS", () => {
    const extensions = [
      "extend view entity I_X with { I_X.Foo }",
      "extend view I_X with ZX_I_X { I_X.Foo }",
      "extend custom entity I_X with { foo : abap.char(10); }",
      "extend abstract entity I_X with { foo : abap.char(10); }",
    ];

    for (const extension of extensions) {
      it(`does not return an extension, ${extension}`, async () => {
        const reg = new Registry().addFile(new MemoryFile("zx_i_x.ddls.asddls", extension));
        await reg.parseAsync();
        const ddls = reg.getFirstObject() as DataDefinition;
        expect(ddls.getTree()).to.not.equal(undefined, "parser error");
        expect(ddls.getDefinitionName()).to.equal("I_X");
        const ddic = new DDIC(reg);
        expect(ddic.lookupDDLS("I_X")).to.equal(undefined);
        expect(ddic.lookupTableOrView2("I_X")).to.equal(undefined);
      });
    }

    it("returns the definition, also when an extension of it exists", async () => {
      const reg = new Registry().addFiles([
        new MemoryFile("zx_i_x.ddls.asddls", "extend view entity I_X with { I_X.Foo }"),
        new MemoryFile("i_x.ddls.asddls", "define view entity I_X as select from mara { key matnr as Id }"),
      ]);
      await reg.parseAsync();
      const found = new DDIC(reg).lookupDDLS("I_X");
      expect(found?.object.getName()).to.equal("I_X");
    });

    it("finds both names, ignoring case, but not the object name", () => {
      const reg = new Registry().addFile(view("zobject", "ZI_Def", "zsql"));
      for (const name of ["ZI_Def", "zi_def", "ZI_DEF", "ZSQL", "zsql", "zSql"]) {
        expect(find(reg, name)).to.equal("ZOBJECT", name);
      }
      expect(find(reg, "ZOBJECT")).to.equal(undefined);
    });

    it("missing and undefined names", () => {
      expect(find(new Registry(), "ZFOO")).to.equal(undefined);
      const reg = new Registry().addFile(view("zobject", "ZI_Def"));
      for (const name of [undefined, "", "undefined", "__proto__", "constructor", "ZFOO", "ZFOO"]) {
        expect(find(reg, name)).to.equal(undefined, name);
      }
    });

    it("first object wins on collisions, across both names", () => {
      const definition = view("zdef", "ZSAME", "ZOTHER1");
      const sql = view("zsql", "ZOTHER2", "ZSAME");
      expect(find(new Registry().addFiles([definition, sql]), "zsame")).to.equal("ZDEF");
      expect(find(new Registry().addFiles([sql, definition]), "zsame")).to.equal("ZSQL");
      // also when the later object is visited first by another lookup
      const reg = new Registry().addFiles([definition, sql]);
      expect(find(reg, "ZOTHER2")).to.equal("ZSQL");
      expect(find(reg, "ZSAME")).to.equal("ZDEF");
    });

    it("add, update and remove files", () => {
      const reg = new Registry();
      expect(find(reg, "ZDEF")).to.equal(undefined);

      reg.addFile(view("zobject", "ZDEF", "ZSQL"));
      expect(find(reg, "ZDEF")).to.equal("ZOBJECT");
      expect(find(reg, "ZSQL")).to.equal("ZOBJECT");

      reg.updateFile(view("zobject", "ZDEF_NEW", "ZSQL_NEW"));
      expect(find(reg, "ZDEF")).to.equal(undefined);
      expect(find(reg, "ZSQL")).to.equal(undefined);
      expect(find(reg, "ZDEF_NEW")).to.equal("ZOBJECT");
      expect(find(reg, "ZSQL_NEW")).to.equal("ZOBJECT");

      // adding a file that already exists replaces it
      reg.addFile(extension("zobject", "ZDEF_NEW"));
      expect(find(reg, "ZDEF_NEW")).to.equal(undefined);
      reg.addFile(view("zobject", "ZDEF"));
      expect(find(reg, "ZDEF")).to.equal("ZOBJECT");

      reg.removeFile(view("zobject", "ZDEF"));
      expect(find(reg, "ZDEF")).to.equal(undefined);
    });

    it("an update or removal of the first object exposes the next, and the other way around", () => {
      const reg = new Registry().addFiles([view("z1", "ZSAME"), view("z2", "ZSAME"), view("z3", "ZSAME")]);
      expect(find(reg, "ZSAME")).to.equal("Z1");
      reg.updateFile(view("z1", "ZOTHER"));
      expect(find(reg, "ZSAME")).to.equal("Z2");
      reg.removeFile(view("z2", "ZSAME"));
      expect(find(reg, "ZSAME")).to.equal("Z3");
      reg.updateFile(view("z1", "ZOTHER", "ZSAME"));
      expect(find(reg, "ZSAME")).to.equal("Z1");
    });

    it("dependencies, replaced and removed", () => {
      const reg = new Registry().addDependency(view("zobject", "ZDEP"));
      expect(find(reg, "ZDEP")).to.equal("ZOBJECT");
      reg.addFile(view("zobject", "ZDEF"));
      expect(find(reg, "ZDEP")).to.equal(undefined);
      expect(find(reg, "ZDEF")).to.equal("ZOBJECT");

      reg.addDependency(view("zdependency", "ZDEP"));
      expect(find(reg, "ZDEP")).to.equal("ZDEPENDENCY");
      reg.removeDependency(reg.getObject("DDLS", "ZDEPENDENCY")!);
      expect(find(reg, "ZDEP")).to.equal(undefined);
    });

    it("the type is current when a source of the view changes", () => {
      const reg = new Registry().addFile(view("zobject", "ZDEF"));
      const before = new DDIC(reg).lookupDDLS("ZDEF")!.type;
      expect(new DDIC(reg).lookupDDLS("ZDEF")!.type).to.equal(before);
      reg.updateFile(view("zobject", "ZDEF", "ZSQL"));
      expect(new DDIC(reg).lookupDDLS("ZDEF")!.type).to.not.equal(before);
    });

    it("quoted and namespaced names", () => {
      const reg = new Registry().addFiles([view("z1", '"foo-bar"'), view("z2", "/foo/bar", "/foo/sql")]);
      expect(find(reg, '"FOO-BAR"')).to.equal("Z1");
      expect(find(reg, "/FOO/BAR")).to.equal("Z2");
      expect(find(reg, "/foo/SQL")).to.equal("Z2");
    });

    it("does not visit the objects for names that are not possible", () => {
      const reg = new Registry().addFile(view("zobject", "ZDEF"));
      expect(countScans(reg, () => {
        for (const name of ["ZDEF-ID", "ZCL=>TYPE", "ZIF~TYPE", "ZDEF[]"]) {
          expect(find(reg, name)).to.equal(undefined);
        }
      })).to.equal(0);
    });
  });

  describe("number of times the data definitions are visited", () => {
    const fields = "{ key f1 as A, f2 as B, src.f3 as C, src.f4 as D }";

    it("once per source of a view, not per field", () => {
      const reg = new Registry().addFile(new MemoryFile("zview.ddls.asddls", `define view entity ZView as select from ztab as src ${fields}`));
      reg.parse();
      const ddls = reg.getObject("DDLS", "ZVIEW") as DataDefinition;
      expect(ddls.hasParserError()).to.not.equal(true);
      expect(countScans(reg, () => { ddls.parseType(reg); })).to.equal(1);
    });

    it("cds_check_syntax, once per source", () => {
      const reg = new Registry().addFile(new MemoryFile("zview.ddls.asddls", `define view entity ZView as select from ztab as src ${fields}`));
      reg.parse();
      const rule = new CDSCheckSyntax().initialize(reg);
      const issues: string[] = [];
      const scans = countScans(reg, () => {
        issues.push(...rule.run(reg.getFirstObject()!).map(i => i.getMessage()));
      });
      expect(issues).to.include('CDS source "ztab" not found');
      expect(scans).to.equal(1);
    });

    it("type lookup, once when there is no type pool", () => {
      const reg = new Registry().addFiles([
        view("zview", "ZDEF"),
        new MemoryFile("zprog.prog.abap", "REPORT zprog.\nDATA foo TYPE abcd_missing."),
      ]);
      reg.parse();
      expect(countScans(reg, () => {
        new SyntaxLogic(reg, reg.getObject("PROG", "ZPROG") as Program).run();
      })).to.equal(1);
    });
  });

});
