# Insertion sort implementation in Python


def insertion_sort(arr):
    # Index 0 alone is already sorted. Insert each remaining value one by one.
    for i in range(1, len(arr)):
        key = arr[i]
        j = i - 1

        # Shift larger values in the sorted section one slot to the right.
        while j >= 0 and arr[j] > key:
            arr[j + 1] = arr[j]
            j -= 1

        # Insert the key into the open slot.
        arr[j + 1] = key

    return arr


if __name__ == "__main__":
    unsorted_array = [8, 3, 5, 1, 4, 2]
    print("Unsorted array:", unsorted_array)

    sorted_array = insertion_sort(unsorted_array.copy())
    print("Sorted array:", sorted_array)
