import * as Statements from "./2_statements/statements";
import * as Expressions from "./2_statements/expressions";
import {Expression} from "./2_statements/combi";
import {IStatement} from "./2_statements/statements/_statement";
import * as Structures from "./3_structures/structures";
import {IStructure} from "./3_structures/structures/_structure";

export class ArtifactsABAP {

  public static getStructures(): IStructure[] {
    const ret: IStructure[] = [];

    const list: any = Structures;
    for (const key in Structures) {
      if (typeof list[key] === "function") {
        ret.push(new list[key]());
      }
    }

    return ret;
  }

  public static getExpressions(): (new () => Expression)[] {
    const ret: (new () => Expression)[] = [];

    const list: any = Expressions;
    for (const key in Expressions) {
      if (typeof list[key] === "function") {
        ret.push(list[key]);
      }
    }

    return ret;
  }

  public static getStatements(): IStatement[] {
    const ret: IStatement[] = [];

    const list: any = Statements;
    for (const key in Statements) {
      if (typeof list[key] === "function") {
        ret.push(new list[key]());
      }
    }

    return ret;
  }

}