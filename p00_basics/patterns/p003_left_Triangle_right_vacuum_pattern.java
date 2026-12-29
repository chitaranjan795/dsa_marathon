import java.util.Scanner;

public class p003_left_Triangle_right_vacuum_pattern {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.println("Enter the dimension: ");
        int dimension = sc.nextInt();
        left_Triangle_right_vacuum(dimension);
    }

    static void left_Triangle_right_vacuum(int dimension) {
        for (int i = dimension; i > 0; --i) {
            for (int j = i; j > 0; --j) {
                System.out.print("* ");
            }
            System.out.println("");
        }
    }
}
