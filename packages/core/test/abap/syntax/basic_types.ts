import {expect} from "chai";
import * as Basic from "../../../src/abap/types/basic";
import {Registry} from "../../../src/registry";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Position} from "../../../src/position";
import {MemoryFile} from "../../../src/files/memory_file";

function resolveType(abap: string, name: string): TypedIdentifier | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, abap)).parse();
  const obj = reg.getFirstObject()! as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findType(name);
}

function expectString(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.StringType);
}

function expectStructure(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.StructureType);
  const tab = identifier!.getType() as Basic.StructureType;
  return tab.getComponents();
}

function expectTable(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.TableType);
  const tab = identifier!.getType() as Basic.TableType;
  return tab.getRowType();
}

function expectVoid(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.VoidType);
}

/*
function expectCharacter(identifier: TypedIdentifier | undefined, length: number) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.CharacterType);
  const type = identifier!.getType() as Basic.CharacterType;
  expect(type.getLength()).to.equal(length);
}
*/

/////////////////////////////////////

describe("Syntax - Basic Types", () => {

  it("nothing", () => {
    const abap = "WRITE foobar.";
    const identifier = resolveType(abap, "sdf");
    expect(identifier).to.equals(undefined);
  });

  it("string", () => {
    const abap = "TYPES foo TYPE string.";
    const type = resolveType(abap, "foo");
    expectString(type);
  });

  it("table", () => {
    const abap = "TYPES foo TYPE STANDARD TABLE OF string.";
    const type = resolveType(abap, "foo");
    const row = expectTable(type);
    expect(row).to.be.instanceOf(Basic.StringType);
  });

  it("structure", () => {
    const abap = `
    TYPES: BEGIN OF foo,
      bar TYPE i,
    END OF foo.`;
    const type = resolveType(abap, "foo");
    const components = expectStructure(type);
    expect(components.length).to.equal(1);
    expect(components[0].name).to.equal("bar");
    expect(components[0].type).to.be.instanceof(Basic.IntegerType);
  });

  it("INCLUDE TYPE, found", () => {
    const abap = `
      TYPES: BEGIN OF foo1,
               field TYPE i,
             END OF foo1.
      TYPES: BEGIN OF foo2,
               moo TYPE f.
          INCLUDE TYPE foo1.
      TYPES END OF foo2.`;
    const type = resolveType(abap, "foo2");
    const components = expectStructure(type);
    expect(components.length).to.equal(2);
    expect(components[0].name).to.equal("moo");
    expect(components[0].type).to.be.instanceof(Basic.FloatType);
    expect(components[1].name).to.equal("field");
    expect(components[1].type).to.be.instanceof(Basic.IntegerType);
  });

  it("INCLUDE TYPE AS RENAMING WITH SUFFIX, a group of the included type stays a group", () => {
    const abap = `
      TYPES: BEGIN OF ty_inner,
               x TYPE i,
             END OF ty_inner.
      TYPES: BEGIN OF ty_mid,
               a TYPE i.
               INCLUDE TYPE ty_inner AS h.
      TYPES  END OF ty_mid.
      TYPES: BEGIN OF ty_outer,
               k TYPE i.
               INCLUDE TYPE ty_mid AS g RENAMING WITH SUFFIX _s.
      TYPES  END OF ty_outer.`;
    const components = expectStructure(resolveType(abap, "ty_outer"));
    expect(components.map(c => c.name)).to.deep.equal(["k", "a_s", "x_s", "h_s", "g"]);
    expect(components.filter(c => c.asInclude === true).map(c => c.name)).to.deep.equal(["h_s", "g"]);
    expect(components.find(c => c.name === "h_s")?.suffix).to.equal("_s");
    expect(components.find(c => c.name === "g")?.suffix).to.equal("_s");
  });

  it("INCLUDE TYPE AS RENAMING WITH SUFFIX twice, the suffixes of a nested group add up", () => {
    const abap = `
      TYPES: BEGIN OF ty_inner,
               x TYPE i,
             END OF ty_inner.
      TYPES: BEGIN OF ty_mid,
               a TYPE i.
               INCLUDE TYPE ty_inner AS h RENAMING WITH SUFFIX _1.
      TYPES  END OF ty_mid.
      TYPES: BEGIN OF ty_outer,
               k TYPE i.
               INCLUDE TYPE ty_mid AS g RENAMING WITH SUFFIX _2.
      TYPES  END OF ty_outer.`;
    const components = expectStructure(resolveType(abap, "ty_outer"));
    expect(components.map(c => c.name)).to.deep.equal(["k", "a_2", "x_1_2", "h_2", "g"]);
    const h = components.find(c => c.name === "h_2");
    expect(h?.asInclude).to.equal(true);
    expect(h?.suffix).to.equal("_1_2");
  });

  it("TYPE unresolveable", () => {
    const abap = "TYPES foo TYPE zsdfsd.";
    const type = resolveType(abap, "foo");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.UnknownType);
  });

  it("TYPE with void INCLUDE TYPE", () => {
    const abap = `
  TYPES: BEGIN OF ty_tpool.
      INCLUDE TYPE textpool.
  TYPES:   split TYPE c LENGTH 8.
  TYPES: END OF ty_tpool.`;
    const type = resolveType(abap, "ty_tpool");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("RAP TYPES are voided", () => {
    const abap = `
TYPES t_mapped  TYPE RESPONSE FOR MAPPED EARLY ZDMO_R_RAPG_ProjectTP.
TYPES t_failed TYPE RESPONSE FOR FAILED EARLY ZDMO_R_RAPG_ProjectTP.
TYPES t_reported TYPE RESPONSE FOR REPORTED EARLY ZDMO_R_RAPG_ProjectTP.
TYPES t_update TYPE STRUCTURE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\node.
TYPES t_create TYPE STRUCTURE FOR CREATE ZDMO_R_RAPG_ProjectTP\\_node.
TYPES t_read TYPE STRUCTURE FOR READ RESULT ZDMO_R_RAPG_ProjectTP\\\\node.
TYPES t_change TYPE REQUEST FOR CHANGE ZDMO_R_RAPG_ProjectTP.`;
    expectVoid(resolveType(abap, "t_mapped"));
    expectVoid(resolveType(abap, "t_failed"));
    expectVoid(resolveType(abap, "t_reported"));
    expectVoid(resolveType(abap, "t_update"));
    expectVoid(resolveType(abap, "t_create"));
    expectVoid(resolveType(abap, "t_read"));
    expectVoid(resolveType(abap, "t_change"));
  });

  it("LIKE voided class", () => {
    const abap = `TYPES ty_x_format LIKE cl_abap_format=>e_html_text.`;
    const type = resolveType(abap, "ty_x_format");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("Table of 1 character hex", () => {
    const abap = `TYPES ty_byte_t TYPE STANDARD TABLE OF x WITH EMPTY KEY.`;
    const type = resolveType(abap, "ty_byte_t")?.getType();
    expect(type).to.be.instanceof(Basic.TableType);
    const tab = type as Basic.TableType;
    expect(tab.getRowType()).to.be.instanceof(Basic.HexType);
  });

  it("TYPES with OCCURS", () => {
    const abap = `TYPES tab TYPE i OCCURS 150.`;
    const type = resolveType(abap, "tab");
    const row = expectTable(type);
    expect(row).to.be.instanceOf(Basic.IntegerType);
  });

});
