import {expect} from "chai";
import {IDDICReferences} from "../src/_iddic_references";
import {DDICReferences} from "../src/ddic_references";
import {Class, DataElement, Domain} from "../src/objects";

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

  it("lookups that found nothing list their users by type and name, and are not listed as where-used", async () => {
    const ref = new DDICReferences();
    const dtel = new DataElement("ZDTEL");
    ref.setUsing(dtel, [], [{type: "DOMA", name: "zdoma"}, {type: "DOMA", name: "ZDOMA"}, {type: "CLAS", name: "ZCLAS"}]);
    expect(ref.listUnresolvedUsers(new Domain("ZDOMA"))).to.deep.equal([{type: "DTEL", name: "ZDTEL"}]);
    expect(ref.listUnresolvedUsers(new Class("zclas"))).to.deep.equal([{type: "DTEL", name: "ZDTEL"}]);
    expect(ref.listUnresolvedUsers(new DataElement("ZDOMA"))).to.deep.equal([]);
    expect(ref.listUnresolvedUsers(new Domain("ZOTHER"))).to.deep.equal([]);
    expect(ref.listUsing(dtel)).to.deep.equal([]);
    expect(ref.listWhereUsed(new Domain("ZDOMA"))).to.deep.equal([]);
  });

  it("lookups that found nothing are replaced by setUsing and removed by clear", async () => {
    const ref = new DDICReferences();
    const dtel = new DataElement("ZDTEL");
    const dtel2 = new DataElement("ZDTEL2");
    ref.setUsing(dtel, [], [{type: "DOMA", name: "ZDOMA"}]);
    ref.setUsing(dtel2, [], [{type: "DOMA", name: "ZDOMA"}, {type: "DOMA", name: "ZDOMA2"}]);
    ref.setUsing(dtel, [{object: new Domain("ZDOMA")}]);
    expect(ref.listUnresolvedUsers(new Domain("ZDOMA"))).to.deep.equal([{type: "DTEL", name: "ZDTEL2"}]);
    ref.clear(dtel2);
    expect(ref.listUnresolvedUsers(new Domain("ZDOMA"))).to.deep.equal([]);
    expect(ref.listUnresolvedUsers(new Domain("ZDOMA2"))).to.deep.equal([]);
    // nothing is kept for users that are gone, the language server keeps one instance for its lifetime
    expect(ref["unresolvedNameTypeIndex"]).to.deep.equal({});
    expect(ref["unresolvedUsersIndex"]).to.deep.equal({});
  });

});
