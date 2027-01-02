import {expect} from "chai";
import {IDDICReferences} from "../src/_iddic_references";
import {DDICReferences} from "../src/ddic_references";
import {DataElement, Domain, Table} from "../src/objects";
import {Identifier} from "../src/abap/1_lexer/tokens";
import {Position} from "../src/position";

function get(): IDDICReferences {
  return new DDICReferences();
}

describe("DDIC References", () => {

  it("empty", async () => {
    const ref = get();
    const obj = new Domain("DOMA1");
    expect(ref.listUsing(obj).length).to.equal(0);
    expect(ref.listWhereUsed(obj).length).to.equal(0);
  });

  it("basic set", async () => {
    const ref = get();
    const obj1 = new Domain("DOMA1");
    const obj2 = new Domain("DOMA2");
    ref.setUsing(obj1, [{object: obj2}]);
    expect(ref.listUsing(obj1).length).to.equal(1);
    expect(ref.listWhereUsed(obj2).length).to.equal(1);
  });

  it("users of a name that was not found are taken once, and not listed as where-used", async () => {
    const ref = new DDICReferences();
    const dtel = new DataElement("ZDTEL");
    ref.setUsing(dtel, [], ["zdoma", "zdomb"]);
    ref.setUsing(dtel, [], ["ZDOMA"]);
    expect(ref.listUsing(dtel)).to.deep.equal([]);
    expect(ref.listWhereUsed(new Domain("ZDOMA"))).to.deep.equal([]);
    expect(ref.takeUnresolvedUsers("ZOTHER")).to.deep.equal([]);
    expect(ref.takeUnresolvedUsers("ZDOMA")).to.deep.equal([{type: "DTEL", name: "ZDTEL"}]);
    expect(ref.takeUnresolvedUsers("ZDOMA")).to.deep.equal([]);
    expect(ref.takeUnresolvedUsers("ZDOMB")).to.deep.equal([{type: "DTEL", name: "ZDTEL"}]);
  });

  it("where-used, users of different types and names, by type and name of the used object", async () => {
    const ref = get();
    const doma = new Domain("ZFOO");
    const users = [new DataElement("ZFOO"), new Table("ZFOO"), new DataElement("ZBAR")];
    for (const u of users) {
      ref.setUsing(u, [{object: doma}]);
    }
    expect(ref.listWhereUsed(doma).map(u => u.type + " " + u.name)).to.have.members(["DTEL ZFOO", "TABL ZFOO", "DTEL ZBAR"]);
    // found by name, also via another instance of the object
    expect(ref.listWhereUsed(new Domain("zfoo")).length).to.equal(3);
    expect(ref.listWhereUsed(new DataElement("ZFOO"))).to.deep.equal([]);
    expect(ref.listWhereUsed(new Domain("ZBAR"))).to.deep.equal([]);
  });

  it("where-used, one entry per reference", async () => {
    const ref = get();
    const doma = new Domain("ZFOO");
    const user = new DataElement("ZBAR");
    const token1 = new Identifier(new Position(1, 1), "zfoo");
    const token2 = new Identifier(new Position(2, 1), "zfoo");
    ref.addUsing(user, {object: doma, token: token1, filename: "a.abap"});
    ref.addUsing(user, {object: new Domain("ZOTHER"), token: token1, filename: "b.abap"});
    ref.addUsing(user, {object: doma, token: token2, filename: "a.abap"});
    ref.addUsing(user, {object: new Table("ZFOO"), token: token2, filename: "b.abap"});
    ref.addUsing(user, {token: token2, filename: "c.abap"});
    expect(ref.listWhereUsed(doma)).to.deep.equal([
      {type: "DTEL", name: "ZBAR", token: token1, filename: "a.abap"},
      {type: "DTEL", name: "ZBAR", token: token2, filename: "a.abap"},
    ]);
  });

  it("where-used follows replaced and cleared references", async () => {
    const ref = get();
    const doma1 = new Domain("ZFOO1");
    const doma2 = new Domain("ZFOO2");
    const user = new DataElement("ZBAR");
    ref.setUsing(user, [{object: doma1}]);
    ref.setUsing(user, [{object: doma2}]);
    expect(ref.listWhereUsed(doma1)).to.deep.equal([]);
    expect(ref.listWhereUsed(doma2).length).to.equal(1);

    ref.clear(user);
    expect(ref.listWhereUsed(doma2)).to.deep.equal([]);

    ref.addUsing(user, {object: doma1});
    expect(ref.listWhereUsed(doma1).length).to.equal(1);
  });

  it("where-used, clearing a user keeps the references of the other users", async () => {
    const ref = get();
    const doma = new Domain("ZFOO");
    const users = [new DataElement("ZFOO"), new Table("ZFOO"), new DataElement("ZBAR")];
    for (const u of users) {
      ref.setUsing(u, [{object: doma}, {object: doma}]);
    }
    ref.clear(users[0]);
    expect(ref.listWhereUsed(doma).map(u => u.type + " " + u.name)).to.deep.equal(["TABL ZFOO", "TABL ZFOO", "DTEL ZBAR", "DTEL ZBAR"]);
  });

});
