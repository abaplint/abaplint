import * as Expressions from "../abap/2_statements/expressions";
import {ExpressionNode} from "../abap/nodes";
import {FunctionModuleDefinition} from "../abap/types";
import {FunctionGroup} from "../objects";
import {IRegistry} from "../_iregistry";

/** The function modules of the registry by name, indexed on first use */
export class FunctionModuleIndex {
  private readonly reg: IRegistry;
  private modules: Map<string, FunctionModuleDefinition> | undefined;

  public constructor(reg: IRegistry) {
    this.reg = reg;
  }

  /** the function module a FunctionName names by a literal, undefined for a name in a variable */
  public findByNameNode(nameNode: ExpressionNode): FunctionModuleDefinition | undefined {
    if (nameNode.findFirstExpression(Expressions.FieldChain) !== undefined) {
      return undefined;
    }
    return this.find(nameNode.concatTokens().replace(/'/g, "").replace(/`/g, ""));
  }

  public find(name: string): FunctionModuleDefinition | undefined {
    if (this.modules === undefined) {
      this.modules = new Map<string, FunctionModuleDefinition>();
      for (const fugr of this.reg.getObjectsByType("FUGR")) {
        for (const module of (fugr as FunctionGroup).getModules()) {
          this.modules.set(module.getName().toUpperCase(), module);
        }
      }
    }
    return this.modules.get(name.toUpperCase());
  }
}
