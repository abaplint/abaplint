import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {Class} from "../../../src/objects";
import {getABAPObjects} from "../../get_abap";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {IRegistry} from "../../../src/_iregistry";
import {MemoryFile} from "../../../src/files/memory_file";
import {CharacterType, DataReference, IntegerType, StringType, StructureType, TableKeyType, TableType, UnknownType, VoidType} from "../../../src/abap/types/basic";

function run(reg: IRegistry) {
  const clas = getABAPObjects(reg)[0] as Class;
  const s = new SyntaxLogic(reg, clas).run().spaghetti;
  const scope = s.getTop().getFirstChild()?.getFirstChild();
  return scope;
}

describe("Types, TYPES", () => {
  it("TYPES structure should sometimes inherit qualified name", () => {
    const abap = `INTERFACE lif.
  TYPES bool TYPE c LENGTH 1.
ENDINTERFACE.
TYPES: BEGIN OF t_data,
         field1 TYPE lif=>bool,
         field2 TYPE c LENGTH 3,
       END OF t_data.
DATA ls_data TYPE t_data.`;

    const reg = new Registry().addFile(new MemoryFile("foo.prog.abap", abap)).parse();
    const scope = run(reg);
    expect(scope).to.not.equal(undefined);
    const data = scope!.findVariable("ls_data");
    expect(data).to.not.equal(undefined);
    const type = data?.getType() as StructureType | undefined;
    expect(type).to.not.equal(undefined);

    expect(type?.getComponentByName("FIELD1")?.getQualifiedName()?.toUpperCase()).to.contain("BOOL");
    expect(type?.getComponentByName("FIELD2")?.getQualifiedName()?.toUpperCase()).to.contain("T_DATA-FIELD2");
  });
});
describe("Types, containsUnknown", () => {
  const tableOptions = {withHeader: false, keyType: TableKeyType.default};

  it("UnknownType", () => {
    expect(new UnknownType("ZUNKNOWN_SET not found").containsUnknown()).to.equal(true);
  });

  it("table of unknown row type", () => {
    const type = new TableType(new UnknownType("ZUNKNOWN_SET not found"), tableOptions);
    expect(type.containsUnknown()).to.equal(true);
  });

  it("structure with unknown component", () => {
    const type = new StructureType([
      {name: "FIELD1", type: IntegerType.get()},
      {name: "FIELD2", type: new UnknownType("ZUNKNOWN_SET not found")}]);
    expect(type.containsUnknown()).to.equal(true);
  });

  it("table of structure with unknown component", () => {
    const row = new StructureType([{name: "FIELD", type: new UnknownType("ZUNKNOWN_SET not found")}]);
    expect(new TableType(row, tableOptions).containsUnknown()).to.equal(true);
  });

  it("data reference to unknown type", () => {
    expect(new DataReference(new UnknownType("ZUNKNOWN_SET not found")).containsUnknown()).to.equal(true);
  });

  it("known types", () => {
    expect(StringType.get().containsUnknown()).to.equal(false);
    expect(new CharacterType(10).containsUnknown()).to.equal(false);
    const structure = new StructureType([
      {name: "FIELD1", type: IntegerType.get()},
      {name: "FIELD2", type: StringType.get()}]);
    expect(structure.containsUnknown()).to.equal(false);
    expect(new TableType(structure, tableOptions).containsUnknown()).to.equal(false);
  });

  it("VoidType is not unknown", () => {
    expect(VoidType.get("ZVOIDED").containsUnknown()).to.equal(false);
    expect(new TableType(VoidType.get("ZVOIDED"), tableOptions).containsUnknown()).to.equal(false);
  });
});
