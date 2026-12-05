import {expect} from "chai";
import {DDIC} from "../src/ddic";
import {MemoryFile} from "../src/files/memory_file";
import {Registry} from "../src/registry";
import {DataDefinition} from "../src/objects";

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
  });

});
