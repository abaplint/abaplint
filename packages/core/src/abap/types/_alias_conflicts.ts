import {Identifier} from "../4_file_information/_identifier";
import {SyntaxInput, syntaxIssue} from "../5_syntax/_syntax_input";
import {IAttributes} from "./_class_attributes";
import {IMethodDefinitions} from "./_method_definitions";
import {ITypeDefinitions} from "./_type_definitions";
import {Alias} from "./alias";
import {IClassDefinition} from "./_class_definition";
import {ObjectOriented} from "../5_syntax/_object_oriented";
import {superClassChain} from "../5_syntax/_super_classes";
import {Visibility} from "../4_file_information/visibility";

/** an alias cannot have the name of a method, attribute or type of the same class or interface,
 * reported at the later of the two declarations. In a class, "METHODS alias REDEFINITION" behind the ALIASES statement
 * is not another declaration, it redefines the method the alias stands for */
export function checkAliasNameConflicts(input: SyntaxInput, aliases: readonly Alias[],
                                        methods: IMethodDefinitions, attributes: IAttributes, types: ITypeDefinitions,
                                        classDefinition?: IClassDefinition): void {
  for (const alias of aliases) {
    const name = alias.getName();
    const other: Identifier | undefined = methods.getByName(name) ?? attributes.findByName(name) ?? types.getByName(name);
    if (other === undefined || other.getFilename() !== alias.getFilename()) {
      continue;
    }
    const later = other.getStart().isAfter(alias.getStart()) ? other : alias;
    if (later === other && classDefinition !== undefined && isRedefinitionOfAlias(input, alias, classDefinition)) {
      continue;
    }
    input.issues.push(syntaxIssue(input, later.getToken(), `"${name}" already defined, ALIASES`));
  }
}

/** true if the class redefines the inherited interface method behind the alias, using the name of the alias */
function isRedefinitionOfAlias(input: SyntaxInput, alias: Alias, classDefinition: IClassDefinition): boolean {
  const methods = classDefinition.getMethodDefinitions();
  const redefinition = methods.getByName(alias.getName());
  // methods of interfaces are public, and a redefinition cannot change the visibility
  if (redefinition?.isRedefinition() !== true || redefinition.getVisibility() !== Visibility.Public) {
    return false;
  }

  const chain = superClassChain(classDefinition, input.scope);
  const interfaceName = alias.getComponent().split("~")[0];
  if (chain.complete === false || input.scope.findInterfaceDefinition(interfaceName) === undefined) {
    return true; // void or unknown, cannot tell
  }

  const helper = new ObjectOriented(input.scope);
  // the interface must be implemented by a super class, not by the class itself
  const method = helper.searchMethodName(chain.supers[0]?.definition, alias.getComponent()).method;
  if (method === undefined || method.isStatic()) {
    return false;
  }

  // the method can only be redefined once, by its own name or by one of its aliases
  const same = [...methods.getAll()].filter(m => m.isRedefinition()
    && helper.searchMethodName(classDefinition, m.getName()).method === method);
  return same.length === 1;
}
