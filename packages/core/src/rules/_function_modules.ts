import * as Expressions from "../abap/2_statements/expressions";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {FunctionModuleDefinition, FunctionModuleParameterDirection} from "../abap/types";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {StructureType, UnknownType, VoidType} from "../abap/types/basic";
import {DDIC} from "../ddic";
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

  /** the function module of a plain call by a literal name, if it is in the registry. A call by a variable is not
   *  checked, nor an RFC, update or background call, which pass the parameters differently */
  public findLocalCall(node: StatementNode): FunctionModuleDefinition | undefined {
    const name = node.findDirectExpression(Expressions.FunctionName);
    if (name === undefined
        || node.findDirectExpression(Expressions.Destination) !== undefined
        || node.findDirectTokenByText("IN") !== undefined
        || node.findDirectTokenByText("STARTING") !== undefined) {
      return undefined;
    }
    return this.findByNameNode(name);
  }

  /** the type of a formal parameter of the function module, if it is typed with a data element,
   *  structure, table type or table field of the registry, or with a complete built-in type.
   *  Anything else is not checked: a generic typing, a type from the function group, a type pool,
   *  a class or a void object */
  public formalType(param: ExpressionNode, direction: FunctionModuleParameterDirection,
                    module: FunctionModuleDefinition): {type: AbstractType, name: string} | undefined {
    const name = param.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase();
    const typeName = module.getParameters().find(p => p.direction === direction && p.name.toUpperCase() === name)?.type?.toUpperCase();
    if (typeName === undefined) {
      return undefined;
    }

    const ddic = new DDIC(this.reg);
    let found = ddic.lookupNoVoid(typeName)?.type;
    if (found === undefined && typeName.includes("-")) {
      const [table, field] = typeName.split("-");
      const structure = ddic.lookupNoVoid(table)?.type;
      if (structure instanceof StructureType) {
        found = structure.getComponentByName(field);
      }
    } else if (found === undefined && ["C", "N", "X", "P"].includes(typeName) === false) {
      // c, n, x and p without a length are generic in a function module signature
      found = ddic.lookupBuiltinType(typeName);
    }

    if (found === undefined || found.isGeneric() || found.containsVoid()
        || found instanceof UnknownType || found instanceof VoidType) {
      return undefined;
    }
    return {type: found, name: typeName};
  }
}
