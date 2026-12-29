import java.util.Scanner;

public class p001_squarePattern {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.println("Enter the square dimension: ");
        int dimension = sc.nextInt();
        squarePattern(dimension);
    }

    static void squarePattern(int dimension) {
        for (int i = 0; i < dimension; i++) {
            for (int j = 0; j < dimension; j++) {
                System.out.print("* ");
            }
            System.out.println("");
        }
    }
}
